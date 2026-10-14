import {
  action,
  internalMutation,
  internalQuery,
  query,
  type ActionCtx,
  type MutationCtx,
} from "./_generated/server";
import { components, internal } from "./_generated/api";
import { ConvexError, v, type Infer } from "convex/values";
import { StripeSubscriptions } from "@convex-dev/stripe";
import Stripe from "stripe";
import { capabilitiesConfig } from "./capabilities.config";
import { billingConfig, onPurchaseCompleted } from "./billing.config";
import { getIdentity } from "./lib/auth";
import {
  MAX_ACTIVE_GRANTS,
  getSubject,
  isGrantActive,
  type Subject,
} from "./lib/capabilities";
import { subjectTypeValidator } from "./lib/capabilityTables";
import {
  isPurchasePaid,
  planCapabilities,
  purchaseGrants,
  reconcileGrants,
  subscriptionGrants,
  withKnownLookupKeys,
  type DesiredGrant,
  type SubscriptionSnapshot,
} from "./lib/billing";

// Stripe billing adapter: turns Stripe state into capability Grants. App code
// never checks Stripe; it checks capabilities. Template-owned (`replace`
// sync, `billing-stripe` feature). See convex/BILLING.md.

const stripeClient = new StripeSubscriptions(components.stripe, {});

function stripeSdk(): Stripe {
  return new Stripe(requireEnv("STRIPE_SECRET_KEY"));
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set on the Convex deployment`);
  }
  return value;
}

function appUrl(path: string): string {
  return new URL(path, requireEnv("APP_URL")).toString();
}

async function requireSubject(ctx: Pick<ActionCtx, "auth">): Promise<Subject> {
  const subject = await getSubject(ctx);
  if (!subject) {
    throw new ConvexError({ code: "UNAUTHENTICATED" });
  }
  return subject;
}

/** Metadata the component reads to link its synced rows to a user or org. */
function linkMetadata(subject: Subject): Record<string, string> {
  return subject.subject_type === "user"
    ? { userId: subject.subject_id }
    : { orgId: subject.subject_id };
}

const subjectArgs = {
  subject_type: subjectTypeValidator,
  subject_id: v.string(),
};

// ---------------------------------------------------------------------------
// Billing Customer: one Stripe customer per Subject
// ---------------------------------------------------------------------------

export const getCustomerId = internalQuery({
  args: subjectArgs,
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, subject) => {
    const row = await ctx.db
      .query("billing_customers")
      .withIndex("by_subject_type_and_subject_id", (q) =>
        q
          .eq("subject_type", subject.subject_type)
          .eq("subject_id", subject.subject_id),
      )
      .first();
    return row?.stripe_customer_id ?? null;
  },
});

/** Link a Stripe customer to a Subject. Returns whichever link wins a race. */
export const linkCustomer = internalMutation({
  args: { ...subjectArgs, stripe_customer_id: v.string() },
  returns: v.string(),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("billing_customers")
      .withIndex("by_subject_type_and_subject_id", (q) =>
        q
          .eq("subject_type", args.subject_type)
          .eq("subject_id", args.subject_id),
      )
      .first();
    if (existing) {
      return existing.stripe_customer_id;
    }
    await ctx.db.insert("billing_customers", {
      ...args,
      created_at: new Date().toISOString(),
    });
    return args.stripe_customer_id;
  },
});

async function getOrCreateCustomer(
  ctx: ActionCtx,
  subject: Subject,
): Promise<string> {
  const existing: string | null = await ctx.runQuery(
    internal.billing.getCustomerId,
    subject,
  );
  if (existing) {
    return existing;
  }
  const identity = await getIdentity(ctx);
  // The idempotency key makes concurrent first checkouts share one customer.
  const { customerId } = await stripeClient.createCustomer(ctx, {
    email: identity?.email,
    name: identity?.name,
    metadata: { ...subject, ...linkMetadata(subject) },
    idempotencyKey: `${subject.subject_type}:${subject.subject_id}`,
  });
  return ctx.runMutation(internal.billing.linkCustomer, {
    ...subject,
    stripe_customer_id: customerId,
  });
}

async function subjectForCustomer(
  ctx: MutationCtx,
  stripeCustomerId: string,
): Promise<Subject | null> {
  const row = await ctx.db
    .query("billing_customers")
    .withIndex("by_stripe_customer_id", (q) =>
      q.eq("stripe_customer_id", stripeCustomerId),
    )
    .first();
  return row
    ? { subject_type: row.subject_type, subject_id: row.subject_id }
    : null;
}

// ---------------------------------------------------------------------------
// Plans (read from Stripe by lookup_key; Stripe is the catalog of record)
// ---------------------------------------------------------------------------

const planValidator = v.object({
  lookupKey: v.string(),
  name: v.string(),
  description: v.union(v.string(), v.null()),
  unitAmount: v.union(v.number(), v.null()),
  currency: v.string(),
  // "day" | "week" | "month" | "year", or null for a one-time price.
  interval: v.union(v.string(), v.null()),
  intervalCount: v.union(v.number(), v.null()),
  capabilities: v.array(v.string()),
});

export type Plan = Infer<typeof planValidator>;

// Stripe accepts at most 10 lookup_keys per prices.list call.
const LOOKUP_KEY_BATCH = 10;

async function activePricesByLookupKey(
  stripe: Stripe,
  lookupKeys: readonly string[],
): Promise<Map<string, Stripe.Price>> {
  const prices = new Map<string, Stripe.Price>();
  for (let i = 0; i < lookupKeys.length; i += LOOKUP_KEY_BATCH) {
    const page = await stripe.prices.list({
      lookup_keys: lookupKeys.slice(i, i + LOOKUP_KEY_BATCH),
      active: true,
      expand: ["data.product"],
      limit: 100,
    });
    for (const price of page.data) {
      if (price.lookup_key) {
        prices.set(price.lookup_key, price);
      }
    }
  }
  return prices;
}

/**
 * Plans from the config, priced from Stripe, in config order. A lookup_key
 * with no active Stripe price is left out. Public: the pricing page calls it
 * signed out.
 */
export const listPlans = action({
  args: {},
  returns: v.array(planValidator),
  handler: async (): Promise<Plan[]> => {
    const lookupKeys = Object.keys(capabilitiesConfig.plans);
    const prices = await activePricesByLookupKey(stripeSdk(), lookupKeys);
    return lookupKeys.flatMap((lookupKey): Plan[] => {
      const price = prices.get(lookupKey);
      if (!price) {
        return [];
      }
      const product =
        typeof price.product === "object" && !price.product.deleted
          ? price.product
          : null;
      return [
        {
          lookupKey,
          name: product?.name ?? price.nickname ?? lookupKey,
          description: product?.description ?? null,
          unitAmount: price.unit_amount,
          currency: price.currency,
          interval: price.recurring?.interval ?? null,
          intervalCount: price.recurring?.interval_count ?? null,
          capabilities: [...(planCapabilities(capabilitiesConfig.plans, lookupKey) ?? [])],
        },
      ];
    });
  },
});

// ---------------------------------------------------------------------------
// Checkout and Customer Portal
// ---------------------------------------------------------------------------

/**
 * Start a Stripe Checkout for one configured plan. The subject comes from
 * auth; the price comes from Stripe by lookup_key, so only prices listed in
 * `plans` can be bought. Promotion codes are accepted on the Checkout page.
 */
export const createCheckout = action({
  args: { lookupKey: v.string() },
  returns: v.object({ url: v.string() }),
  handler: async (ctx, { lookupKey }): Promise<{ url: string }> => {
    const subject = await requireSubject(ctx);
    if (!planCapabilities(capabilitiesConfig.plans, lookupKey)) {
      throw new ConvexError({ code: "UNKNOWN_PLAN", lookupKey });
    }
    const price = (await activePricesByLookupKey(stripeSdk(), [lookupKey])).get(
      lookupKey,
    );
    if (!price) {
      throw new ConvexError({ code: "PLAN_NOT_IN_STRIPE", lookupKey });
    }
    const customerId = await getOrCreateCustomer(ctx, subject);
    const mode = price.type === "recurring" ? "subscription" : "payment";
    const metadata = { ...subject, ...linkMetadata(subject) };
    const session = await stripeClient.createCheckoutSession(ctx, {
      priceId: price.id,
      customerId,
      mode,
      successUrl: appUrl(billingConfig.successPath),
      cancelUrl: appUrl(billingConfig.cancelPath),
      metadata: { ...metadata, lookup_key: lookupKey },
      ...(mode === "subscription"
        ? { subscriptionMetadata: metadata }
        : { paymentIntentMetadata: metadata }),
      params: { allow_promotion_codes: true },
    });
    if (!session.url) {
      throw new Error("Stripe returned a Checkout Session without a URL");
    }
    return { url: session.url };
  },
});

/** A Stripe Customer Portal link for the caller's Billing Customer. */
export const createPortalSession = action({
  args: {},
  returns: v.object({ url: v.string() }),
  handler: async (ctx): Promise<{ url: string }> => {
    const subject = await requireSubject(ctx);
    const customerId: string | null = await ctx.runQuery(
      internal.billing.getCustomerId,
      subject,
    );
    if (!customerId) {
      throw new ConvexError({ code: "NO_BILLING_CUSTOMER" });
    }
    return stripeClient.createCustomerPortalSession(ctx, {
      customerId,
      returnUrl: appUrl(billingConfig.portalReturnPath),
    });
  },
});

// ---------------------------------------------------------------------------
// Billing summary for the UI
// ---------------------------------------------------------------------------

// Stripe never moves a subscription out of these, so the billing page hides
// them. `unpaid` and `paused` stay listed: they grant nothing, but the user
// fixes them from the portal.
const ENDED_STATUSES: readonly string[] = ["canceled", "incomplete_expired"];

export const getMyBilling = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      hasCustomer: v.boolean(),
      subscriptions: v.array(
        v.object({
          id: v.string(),
          status: v.string(),
          currentPeriodEnd: v.number(),
          cancelAtPeriodEnd: v.boolean(),
          capabilities: v.array(v.string()),
        }),
      ),
      purchases: v.array(
        v.object({
          id: v.string(),
          lookupKeys: v.array(v.string()),
          amountTotal: v.union(v.number(), v.null()),
          currency: v.union(v.string(), v.null()),
          createdAt: v.string(),
        }),
      ),
    }),
  ),
  handler: async (ctx) => {
    const subject = await getSubject(ctx);
    if (!subject) {
      return null;
    }
    const customer = await ctx.db
      .query("billing_customers")
      .withIndex("by_subject_type_and_subject_id", (q) =>
        q
          .eq("subject_type", subject.subject_type)
          .eq("subject_id", subject.subject_id),
      )
      .first();
    const subscriptions = (
      customer
        ? await ctx.runQuery(components.stripe.public.listSubscriptions, {
            stripeCustomerId: customer.stripe_customer_id,
          })
        : []
    ).filter((subscription) => !ENDED_STATUSES.includes(subscription.status));
    const now = Date.now();
    // Read each listed subscription's grants by source_ref instead of the
    // subject's whole grant history. Grants are patched in place, one row
    // per capability, so each read stays small.
    const subscriptionCapabilities = await Promise.all(
      subscriptions.map(async (subscription) => {
        const grants = await ctx.db
          .query("entitlement_grants")
          .withIndex("by_source_and_source_ref", (q) =>
            q
              .eq("source", "subscription")
              .eq("source_ref", subscription.stripeSubscriptionId),
          )
          .take(MAX_ACTIVE_GRANTS);
        return grants
          .filter(
            (grant) =>
              grant.subject_type === subject.subject_type &&
              grant.subject_id === subject.subject_id &&
              isGrantActive(grant, now),
          )
          .map((grant) => grant.capability)
          .sort();
      }),
    );
    const purchases = await ctx.db
      .query("purchases")
      .withIndex("by_subject_type_and_subject_id", (q) =>
        q
          .eq("subject_type", subject.subject_type)
          .eq("subject_id", subject.subject_id),
      )
      .order("desc")
      .take(50);
    return {
      hasCustomer: customer !== null,
      subscriptions: subscriptions.map((subscription, index) => ({
        id: subscription.stripeSubscriptionId,
        status: subscription.status,
        currentPeriodEnd: subscription.currentPeriodEnd,
        cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
        capabilities: subscriptionCapabilities[index],
      })),
      purchases: purchases.map((purchase) => ({
        id: purchase.stripe_checkout_session_id,
        lookupKeys: purchase.lookup_keys,
        amountTotal: purchase.amount_total,
        currency: purchase.currency,
        createdAt: purchase.created_at,
      })),
    };
  },
});

// ---------------------------------------------------------------------------
// Webhook -> Grants (called from convex/lib/billingWebhook.ts)
// ---------------------------------------------------------------------------

/** Make one source_ref's grants match `desired`. Idempotent. */
async function applyGrants(
  ctx: MutationCtx,
  subject: Subject,
  source: "subscription" | "purchase",
  sourceRef: string,
  desired: DesiredGrant[],
): Promise<void> {
  const existing = await ctx.db
    .query("entitlement_grants")
    .withIndex("by_source_and_source_ref", (q) =>
      q.eq("source", source).eq("source_ref", sourceRef),
    )
    .collect();
  const now = new Date().toISOString();
  const changes = reconcileGrants(existing, desired, now);
  for (const patch of changes.patches) {
    await ctx.db.patch(patch._id, {
      expires_at: patch.expires_at,
      revoked_at: patch.revoked_at,
    });
  }
  for (const grant of changes.inserts) {
    await ctx.db.insert("entitlement_grants", {
      ...subject,
      capability: grant.capability,
      source,
      source_ref: sourceRef,
      expires_at: grant.expires_at,
      revoked_at: null,
      created_at: now,
    });
  }
}

/**
 * Record which plan each of the subscription's prices belongs to, and return
 * what is known for the prices Stripe now reports without a lookup_key.
 */
async function rememberPlanPrices(
  ctx: MutationCtx,
  subscription: SubscriptionSnapshot,
): Promise<Map<string, string>> {
  const known = new Map<string, string>();
  for (const item of subscription.items) {
    const row = await ctx.db
      .query("billing_prices")
      .withIndex("by_stripe_price_id", (q) =>
        q.eq("stripe_price_id", item.priceId),
      )
      .first();
    if (item.lookupKey === null) {
      if (row) {
        known.set(item.priceId, row.lookup_key);
      }
    } else if (
      planCapabilities(capabilitiesConfig.plans, item.lookupKey) &&
      row?.lookup_key !== item.lookupKey
    ) {
      const fields = {
        lookup_key: item.lookupKey,
        updated_at: new Date().toISOString(),
      };
      if (row) {
        await ctx.db.patch(row._id, fields);
      } else {
        await ctx.db.insert("billing_prices", {
          stripe_price_id: item.priceId,
          ...fields,
        });
      }
    }
  }
  return known;
}

export const subscriptionSnapshotValidator = v.object({
  id: v.string(),
  customerId: v.string(),
  // Any Stripe status; ones the mapping does not know revoke.
  status: v.string(),
  items: v.array(
    v.object({
      priceId: v.string(),
      lookupKey: v.union(v.string(), v.null()),
      currentPeriodStart: v.number(),
      currentPeriodEnd: v.number(),
    }),
  ),
});

export const purchaseSnapshotValidator = v.object({
  checkoutSessionId: v.string(),
  customerId: v.string(),
  paymentStatus: v.string(),
  amountTotal: v.union(v.number(), v.null()),
  currency: v.union(v.string(), v.null()),
  items: v.array(
    v.object({
      lookupKey: v.union(v.string(), v.null()),
      quantity: v.number(),
    }),
  ),
});

const applyResult = v.union(
  v.literal("applied"),
  v.literal("unknown_customer"),
  v.literal("unpaid"),
  v.literal("already_recorded"),
);

/** Sync a subscription's grants to its current Stripe state. */
export const applySubscription = internalMutation({
  args: { subscription: subscriptionSnapshotValidator },
  returns: applyResult,
  handler: async (ctx, { subscription }) => {
    const subject = await subjectForCustomer(ctx, subscription.customerId);
    if (!subject) {
      console.warn(
        `Stripe subscription ${subscription.id} has no Billing Customer for ${subscription.customerId}; no grants written`,
      );
      return "unknown_customer";
    }
    const known = await rememberPlanPrices(ctx, subscription);
    await applyGrants(
      ctx,
      subject,
      "subscription",
      subscription.id,
      subscriptionGrants(
        withKnownLookupKeys(subscription, known),
        capabilitiesConfig.plans,
        billingConfig.subscriptionGracePeriodMs,
      ),
    );
    return "applied";
  },
});

/**
 * Record a paid one-time purchase, grant its plans' capabilities, and run
 * onPurchaseCompleted. Keyed by Checkout Session, so a redelivered webhook
 * records nothing new and does not run the hook again.
 */
export const applyPurchase = internalMutation({
  args: { purchase: purchaseSnapshotValidator },
  returns: applyResult,
  handler: async (ctx, { purchase }) => {
    if (!isPurchasePaid(purchase)) {
      return "unpaid";
    }
    const subject = await subjectForCustomer(ctx, purchase.customerId);
    if (!subject) {
      console.warn(
        `Stripe checkout ${purchase.checkoutSessionId} has no Billing Customer for ${purchase.customerId}; no purchase recorded`,
      );
      return "unknown_customer";
    }
    const existing = await ctx.db
      .query("purchases")
      .withIndex("by_stripe_checkout_session_id", (q) =>
        q.eq("stripe_checkout_session_id", purchase.checkoutSessionId),
      )
      .first();
    if (existing) {
      return "already_recorded";
    }
    const purchaseId = await ctx.db.insert("purchases", {
      ...subject,
      stripe_checkout_session_id: purchase.checkoutSessionId,
      stripe_customer_id: purchase.customerId,
      lookup_keys: purchase.items.flatMap((item) =>
        item.lookupKey === null ? [] : [item.lookupKey],
      ),
      amount_total: purchase.amountTotal,
      currency: purchase.currency,
      created_at: new Date().toISOString(),
    });
    await applyGrants(
      ctx,
      subject,
      "purchase",
      purchase.checkoutSessionId,
      purchaseGrants(purchase, capabilitiesConfig.plans),
    );
    const row = await ctx.db.get(purchaseId);
    if (row) {
      await onPurchaseCompleted(ctx, row);
    }
    return "applied";
  },
});

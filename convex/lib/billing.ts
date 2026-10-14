import type Stripe from "stripe";
import type { Capability, CapabilitiesConfig } from "./capabilities";

// Pure Stripe -> Grant mapping for the optional Stripe billing adapter
// (`billing-stripe` sync feature). Nothing here touches the database or the
// network, so every rule is unit-tested in convex/__tests__/billing.test.ts.
// Template-owned (`replace` sync). See convex/BILLING.md.

export type Plans = CapabilitiesConfig["plans"];

/** The subscription fields the mapping reads. Times are Unix seconds. */
export type SubscriptionSnapshot = {
  id: string;
  customerId: string;
  /** A Stripe.Subscription.Status; unknown future values revoke. */
  status: string;
  items: {
    priceId: string;
    lookupKey: string | null;
    currentPeriodStart: number;
    currentPeriodEnd: number;
  }[];
};

/** The fields of a completed one-time Checkout Session the mapping reads. */
export type PurchaseSnapshot = {
  checkoutSessionId: string;
  customerId: string;
  paymentStatus: string;
  amountTotal: number | null;
  currency: string | null;
  items: { lookupKey: string | null; quantity: number }[];
};

/** A grant the current Stripe state calls for. */
export type DesiredGrant = { capability: string; expires_at: string | null };

/** An existing grant row for one source_ref. */
export type ExistingGrant<Id> = {
  _id: Id;
  capability: string;
  expires_at: string | null;
  revoked_at: string | null;
};

export type GrantChanges<Id> = {
  inserts: DesiredGrant[];
  patches: { _id: Id; expires_at: string | null; revoked_at: string | null }[];
};

/**
 * Statuses that keep grants alive. `past_due` keeps them only through the
 * grace period counted from the start of the unpaid period; Stripe's retries
 * either pay the invoice (back to `active`) or end in `unpaid`/`canceled`.
 * Every other status (`unpaid`, `canceled`, `incomplete`,
 * `incomplete_expired`, `paused`) revokes.
 */
const ACTIVE_STATUSES: readonly string[] = [
  "active",
  "trialing",
];

/**
 * A plan's capabilities, or undefined if `lookupKey` is not in the config.
 * Own properties only, so "toString" is never a plan.
 */
export function planCapabilities(
  plans: Plans,
  lookupKey: string,
): readonly Capability[] | undefined {
  return Object.prototype.hasOwnProperty.call(plans, lookupKey)
    ? plans[lookupKey]
    : undefined;
}

export function subscriptionSnapshot(
  subscription: Stripe.Subscription,
): SubscriptionSnapshot {
  return {
    id: subscription.id,
    customerId: stripeId(subscription.customer),
    status: subscription.status,
    items: subscription.items.data.map((item) => ({
      priceId: item.price.id,
      lookupKey: item.price.lookup_key,
      currentPeriodStart: item.current_period_start,
      currentPeriodEnd: item.current_period_end,
    })),
  };
}

/**
 * Null unless the session is a one-time payment with a customer. Subscription
 * checkouts are handled by the subscription events instead. `session` must
 * have `line_items` expanded; a session without them maps to no items.
 *
 * createCheckout writes the chosen plan to the session's `lookup_key`
 * metadata. A single-item session uses that key, so a lookup_key transferred
 * to a new price while payment was pending still grants the plan the customer
 * paid for.
 */
export function purchaseSnapshot(
  session: Stripe.Checkout.Session,
): PurchaseSnapshot | null {
  if (session.mode !== "payment" || !session.customer) {
    return null;
  }
  const lineItems = session.line_items?.data ?? [];
  const checkoutLookupKey =
    lineItems.length === 1 ? (session.metadata?.lookup_key ?? null) : null;
  return {
    checkoutSessionId: session.id,
    customerId: stripeId(session.customer),
    paymentStatus: session.payment_status,
    amountTotal: session.amount_total,
    currency: session.currency,
    items: lineItems.map((item) => ({
      lookupKey: checkoutLookupKey ?? item.price?.lookup_key ?? null,
      quantity: item.quantity ?? 1,
    })),
  };
}

/**
 * Fill in lookup keys that Stripe no longer reports. Moving a lookup_key to a
 * new price leaves existing subscriptions on the old price with a null
 * lookup_key; `known` maps price IDs seen earlier with a plan's key to that
 * key, so those subscribers keep their plan.
 */
export function withKnownLookupKeys(
  snapshot: SubscriptionSnapshot,
  known: ReadonlyMap<string, string>,
): SubscriptionSnapshot {
  return {
    ...snapshot,
    items: snapshot.items.map((item) =>
      item.lookupKey === null
        ? { ...item, lookupKey: known.get(item.priceId) ?? null }
        : item,
    ),
  };
}

/**
 * Grants for a subscription's current state. Active and trialing
 * subscriptions grant each item's plan capabilities until that item's period
 * end plus `gracePeriodMs`. Unknown lookup keys grant nothing.
 */
export function subscriptionGrants(
  snapshot: SubscriptionSnapshot,
  plans: Plans,
  gracePeriodMs: number,
): DesiredGrant[] {
  const pastDue = snapshot.status === "past_due";
  if (!pastDue && !ACTIVE_STATUSES.includes(snapshot.status)) {
    return [];
  }
  const expiries = new Map<string, number>();
  for (const item of snapshot.items) {
    if (item.lookupKey === null) {
      continue;
    }
    const until =
      (pastDue ? item.currentPeriodStart : item.currentPeriodEnd) * 1000 +
      gracePeriodMs;
    for (const capability of planCapabilities(plans, item.lookupKey) ?? []) {
      expiries.set(capability, Math.max(expiries.get(capability) ?? 0, until));
    }
  }
  return sortGrants(
    [...expiries].map(([capability, until]) => ({
      capability,
      expires_at: new Date(until).toISOString(),
    })),
  );
}

/** Grants for a paid one-time purchase. They do not expire. */
export function purchaseGrants(
  snapshot: PurchaseSnapshot,
  plans: Plans,
): DesiredGrant[] {
  if (!isPurchasePaid(snapshot)) {
    return [];
  }
  const capabilities = new Set<string>();
  for (const item of snapshot.items) {
    if (item.lookupKey === null) {
      continue;
    }
    for (const capability of planCapabilities(plans, item.lookupKey) ?? []) {
      capabilities.add(capability);
    }
  }
  return sortGrants(
    [...capabilities].map((capability) => ({ capability, expires_at: null })),
  );
}

/** Delayed payment methods complete the session unpaid and pay later. */
export function isPurchasePaid(snapshot: PurchaseSnapshot): boolean {
  return (
    snapshot.paymentStatus === "paid" ||
    snapshot.paymentStatus === "no_payment_required"
  );
}

/**
 * The writes that make one source_ref's grant rows match `desired`. Rows are
 * patched in place (one per capability), so applying the same state twice
 * changes nothing. Capabilities no longer desired are revoked, and a
 * previously revoked capability that is desired again is restored.
 */
export function reconcileGrants<Id>(
  existing: readonly ExistingGrant<Id>[],
  desired: readonly DesiredGrant[],
  nowIso: string,
): GrantChanges<Id> {
  const wanted = new Map(desired.map((grant) => [grant.capability, grant]));
  const changes: GrantChanges<Id> = { inserts: [], patches: [] };
  const seen = new Set<string>();

  for (const row of existing) {
    const target = seen.has(row.capability)
      ? undefined
      : wanted.get(row.capability);
    seen.add(row.capability);
    if (target) {
      if (row.expires_at !== target.expires_at || row.revoked_at !== null) {
        changes.patches.push({
          _id: row._id,
          expires_at: target.expires_at,
          revoked_at: null,
        });
      }
    } else if (row.revoked_at === null) {
      // Not wanted, or a duplicate row for a capability already handled.
      changes.patches.push({
        _id: row._id,
        expires_at: row.expires_at,
        revoked_at: nowIso,
      });
    }
  }
  for (const grant of desired) {
    if (!seen.has(grant.capability)) {
      changes.inserts.push(grant);
    }
  }
  return changes;
}

function sortGrants(grants: DesiredGrant[]): DesiredGrant[] {
  return grants.sort((a, b) => a.capability.localeCompare(b.capability));
}

function stripeId(value: string | { id: string }): string {
  return typeof value === "string" ? value : value.id;
}

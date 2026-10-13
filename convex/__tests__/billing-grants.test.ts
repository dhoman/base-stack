// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { describe, expect, it, vi } from "vitest";
import { convexTest } from "convex-test";
import { api, components, internal } from "../_generated/api";
import schema from "../schema";
import stripeSchema from "../../node_modules/@convex-dev/stripe/src/component/schema";
import * as billingConfigModule from "../billing.config";
import type { PurchaseSnapshot, SubscriptionSnapshot } from "../lib/billing";

// The app owns `plans`, so these tests pin their own instead of depending on
// whatever a downstream app sells.
vi.mock("../capabilities.config", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("../capabilities.config")>();
  return {
    capabilitiesConfig: {
      ...original.capabilitiesConfig,
      plans: {
        pro_monthly: ["pro.access"],
        export_pack: ["todos.export"],
      },
    },
  };
});

// Negated patterns instead of extglobs: Vite 8 matches nothing for `!(...)`.
const modules = import.meta.glob(["../**/*.*s", "!../**/*.*.*s"]);
const stripeModules = import.meta.glob([
  "../../node_modules/@convex-dev/stripe/src/component/**/*.ts",
  "!../../node_modules/@convex-dev/stripe/src/component/**/*.test.ts",
]);

const USER = "user_alice";
const CUSTOMER = "cus_alice";
const DAY = 24 * 60 * 60 * 1000;

function setup(): ReturnType<typeof convexTest> {
  const t = convexTest(schema, modules);
  t.registerComponent("stripe", stripeSchema, stripeModules);
  return t;
}

async function linkAlice(t: ReturnType<typeof convexTest>): Promise<void> {
  await t.mutation(internal.billing.linkCustomer, {
    subject_type: "user",
    subject_id: USER,
    stripe_customer_id: CUSTOMER,
  });
}

function subscription(
  status: string,
  periodEndMs: number = Date.now() + 30 * DAY,
  lookupKey: string | null = "pro_monthly",
  priceId: string = "price_pro_v1",
): SubscriptionSnapshot {
  return {
    id: "sub_1",
    customerId: CUSTOMER,
    status,
    items: [
      {
        priceId,
        lookupKey,
        currentPeriodStart: Math.floor((periodEndMs - 30 * DAY) / 1000),
        currentPeriodEnd: Math.floor(periodEndMs / 1000),
      },
    ],
  };
}

function purchase(overrides: Partial<PurchaseSnapshot> = {}): PurchaseSnapshot {
  return {
    checkoutSessionId: "cs_1",
    customerId: CUSTOMER,
    paymentStatus: "paid",
    amountTotal: 900,
    currency: "usd",
    items: [{ lookupKey: "export_pack", quantity: 1 }],
    ...overrides,
  };
}

async function grantsFor(
  t: ReturnType<typeof convexTest>,
  sourceRef: string,
): Promise<{ capability: string; expires_at: string | null; revoked_at: string | null }[]> {
  const rows = await t.run((ctx) =>
    ctx.db.query("entitlement_grants").collect(),
  );
  return rows
    .filter((row) => row.source_ref === sourceRef)
    .map(({ capability, expires_at, revoked_at }) => ({
      capability,
      expires_at,
      revoked_at,
    }));
}

async function capabilitiesOfAlice(
  t: ReturnType<typeof convexTest>,
): Promise<string[]> {
  return t
    .withIdentity({ subject: USER })
    .query(api.capabilities.getMyCapabilities, {});
}

describe("billing customer link", () => {
  it("keeps the first Stripe customer linked to a subject", async () => {
    const t = setup();
    await linkAlice(t);
    const winner = await t.mutation(internal.billing.linkCustomer, {
      subject_type: "user",
      subject_id: USER,
      stripe_customer_id: "cus_other",
    });
    expect(winner).toBe(CUSTOMER);
    expect(
      await t.query(internal.billing.getCustomerId, {
        subject_type: "user",
        subject_id: USER,
      }),
    ).toBe(CUSTOMER);
  });
});

describe("applySubscription", () => {
  it("grants plan capabilities to the customer's subject until period end plus grace", async () => {
    const t = setup();
    await linkAlice(t);
    const periodEnd = Date.now() + 30 * DAY;
    expect(
      await t.mutation(internal.billing.applySubscription, {
        subscription: subscription("active", periodEnd),
      }),
    ).toBe("applied");

    const grants = await grantsFor(t, "sub_1");
    expect(grants).toEqual([
      {
        capability: "pro.access",
        expires_at: new Date(
          Math.floor(periodEnd / 1000) * 1000 + DAY,
        ).toISOString(),
        revoked_at: null,
      },
    ]);
    expect(await capabilitiesOfAlice(t)).toContain("pro.access");
  });

  it("is idempotent when the same state is applied twice", async () => {
    const t = setup();
    await linkAlice(t);
    const args = { subscription: subscription("active") };
    await t.mutation(internal.billing.applySubscription, args);
    await t.mutation(internal.billing.applySubscription, args);
    expect(await grantsFor(t, "sub_1")).toHaveLength(1);
  });

  it("extends the same row on renewal", async () => {
    const t = setup();
    await linkAlice(t);
    await t.mutation(internal.billing.applySubscription, {
      subscription: subscription("active", Date.now() + 30 * DAY),
    });
    const renewedEnd = Date.now() + 60 * DAY;
    await t.mutation(internal.billing.applySubscription, {
      subscription: subscription("active", renewedEnd),
    });
    const grants = await grantsFor(t, "sub_1");
    expect(grants).toHaveLength(1);
    expect(Date.parse(grants[0].expires_at!)).toBeGreaterThan(
      renewedEnd - 1000,
    );
  });

  it.each(["canceled", "unpaid"])(
    "revokes on %s and removes the capability",
    async (status) => {
      const t = setup();
      await linkAlice(t);
      await t.mutation(internal.billing.applySubscription, {
        subscription: subscription("active"),
      });
      await t.mutation(internal.billing.applySubscription, {
        subscription: subscription(status),
      });
      const [grant] = await grantsFor(t, "sub_1");
      expect(grant.revoked_at).not.toBeNull();
      expect(await capabilitiesOfAlice(t)).not.toContain("pro.access");
    },
  );

  it("restores access when an unpaid subscription is paid", async () => {
    const t = setup();
    await linkAlice(t);
    await t.mutation(internal.billing.applySubscription, {
      subscription: subscription("unpaid"),
    });
    expect(await grantsFor(t, "sub_1")).toEqual([]);
    await t.mutation(internal.billing.applySubscription, {
      subscription: subscription("active"),
    });
    await t.mutation(internal.billing.applySubscription, {
      subscription: subscription("unpaid"),
    });
    await t.mutation(internal.billing.applySubscription, {
      subscription: subscription("active"),
    });
    const grants = await grantsFor(t, "sub_1");
    expect(grants).toHaveLength(1);
    expect(grants[0].revoked_at).toBeNull();
  });

  it("keeps the plan after its lookup_key moves to a new price", async () => {
    const t = setup();
    await linkAlice(t);
    await t.mutation(internal.billing.applySubscription, {
      subscription: subscription("active"),
    });
    // "Transfer lookup key" in Stripe: the old price now reports none.
    const renewedEnd = Date.now() + 60 * DAY;
    await t.mutation(internal.billing.applySubscription, {
      subscription: subscription("active", renewedEnd, null),
    });
    const grants = await grantsFor(t, "sub_1");
    expect(grants).toHaveLength(1);
    expect(grants[0].revoked_at).toBeNull();
    expect(Date.parse(grants[0].expires_at!)).toBeGreaterThan(
      renewedEnd - 1000,
    );
    expect(await capabilitiesOfAlice(t)).toContain("pro.access");
  });

  it("grants nothing for a price never seen with a plan's lookup_key", async () => {
    const t = setup();
    await linkAlice(t);
    await t.mutation(internal.billing.applySubscription, {
      subscription: subscription("active", undefined, null, "price_unknown"),
    });
    expect(await grantsFor(t, "sub_1")).toEqual([]);
  });

  it("writes nothing for a customer with no Billing Customer link", async () => {
    const t = setup();
    expect(
      await t.mutation(internal.billing.applySubscription, {
        subscription: subscription("active"),
      }),
    ).toBe("unknown_customer");
    expect(await grantsFor(t, "sub_1")).toEqual([]);
  });
});

describe("applyPurchase", () => {
  it("records the purchase, grants without expiry, and runs the hook once", async () => {
    const hook = vi
      .spyOn(billingConfigModule, "onPurchaseCompleted")
      .mockResolvedValue();
    const t = setup();
    await linkAlice(t);

    expect(
      await t.mutation(internal.billing.applyPurchase, { purchase: purchase() }),
    ).toBe("applied");
    // Stripe redelivers the webhook.
    expect(
      await t.mutation(internal.billing.applyPurchase, { purchase: purchase() }),
    ).toBe("already_recorded");

    expect(await grantsFor(t, "cs_1")).toEqual([
      { capability: "todos.export", expires_at: null, revoked_at: null },
    ]);
    const purchases = await t.run((ctx) => ctx.db.query("purchases").collect());
    expect(purchases).toHaveLength(1);
    expect(purchases[0]).toMatchObject({
      subject_id: USER,
      lookup_keys: ["export_pack"],
      amount_total: 900,
    });
    expect(hook).toHaveBeenCalledTimes(1);
    expect(hook.mock.calls[0][1]).toMatchObject({
      stripe_checkout_session_id: "cs_1",
    });
    expect(await capabilitiesOfAlice(t)).toContain("todos.export");
    hook.mockRestore();
  });

  it("records nothing while a delayed payment is unpaid", async () => {
    const t = setup();
    await linkAlice(t);
    expect(
      await t.mutation(internal.billing.applyPurchase, {
        purchase: purchase({ paymentStatus: "unpaid" }),
      }),
    ).toBe("unpaid");
    expect(await t.run((ctx) => ctx.db.query("purchases").collect())).toEqual(
      [],
    );
  });

  it("rolls back the purchase and grants when the hook throws", async () => {
    const hook = vi
      .spyOn(billingConfigModule, "onPurchaseCompleted")
      .mockRejectedValue(new Error("fulfilment failed"));
    const t = setup();
    await linkAlice(t);
    await expect(
      t.mutation(internal.billing.applyPurchase, { purchase: purchase() }),
    ).rejects.toThrow(/fulfilment failed/);
    expect(await t.run((ctx) => ctx.db.query("purchases").collect())).toEqual(
      [],
    );
    expect(await grantsFor(t, "cs_1")).toEqual([]);
    hook.mockRestore();
  });
});

describe("getMyBilling", () => {
  it("returns null signed out and an empty summary before any checkout", async () => {
    const t = setup();
    expect(await t.query(api.billing.getMyBilling, {})).toBeNull();
    expect(
      await t.withIdentity({ subject: USER }).query(api.billing.getMyBilling, {}),
    ).toEqual({ hasCustomer: false, subscriptions: [], purchases: [] });
  });

  it("hides ended subscriptions but keeps ones the user can still fix", async () => {
    const t = setup();
    await linkAlice(t);
    const periodEnd = Math.floor((Date.now() + 30 * DAY) / 1000);
    for (const [id, status] of [
      ["sub_canceled", "canceled"],
      ["sub_expired", "incomplete_expired"],
      ["sub_unpaid", "unpaid"],
      ["sub_active", "active"],
    ]) {
      await t.mutation(components.stripe.private.handleSubscriptionCreated, {
        stripeSubscriptionId: id,
        stripeCustomerId: CUSTOMER,
        status,
        currentPeriodEnd: periodEnd,
        cancelAtPeriodEnd: false,
        priceId: "price_pro_v1",
        metadata: {},
      });
    }
    const billing = await t
      .withIdentity({ subject: USER })
      .query(api.billing.getMyBilling, {});
    expect(billing?.subscriptions.map((subscription) => subscription.id).sort()).toEqual([
      "sub_active",
      "sub_unpaid",
    ]);
  });

  it("lists only capabilities that are still active, not lapsed ones", async () => {
    const t = setup();
    await linkAlice(t);
    // What the component's webhook sync writes for the subscription.
    await t.mutation(components.stripe.private.handleSubscriptionCreated, {
      stripeSubscriptionId: "sub_1",
      stripeCustomerId: CUSTOMER,
      status: "past_due",
      currentPeriodEnd: Math.floor((Date.now() + 30 * DAY) / 1000),
      cancelAtPeriodEnd: false,
      priceId: "price_pro_v1",
      metadata: {},
    });
    await t.mutation(internal.billing.applySubscription, {
      subscription: subscription("active"),
    });
    const asAlice = t.withIdentity({ subject: USER });
    expect(
      (await asAlice.query(api.billing.getMyBilling, {}))?.subscriptions[0]
        .capabilities,
    ).toEqual(["pro.access"]);

    // past_due whose grace ran out: the grant has expired, not been revoked.
    await t.mutation(internal.billing.applySubscription, {
      subscription: subscription("past_due", Date.now() - 1 * DAY),
    });
    const [grant] = await grantsFor(t, "sub_1");
    expect(grant.revoked_at).toBeNull();
    expect(Date.parse(grant.expires_at!)).toBeLessThan(Date.now());
    expect(
      (await asAlice.query(api.billing.getMyBilling, {}))?.subscriptions[0]
        .capabilities,
    ).toEqual([]);
    expect(await capabilitiesOfAlice(t)).not.toContain("pro.access");
  });
});

describe("billing actions", () => {
  it("rejects an unauthenticated checkout", async () => {
    const t = setup();
    await expect(
      t.action(api.billing.createCheckout, { lookupKey: "pro_monthly" }),
    ).rejects.toThrow(/UNAUTHENTICATED/);
  });

  it("rejects a lookup_key that is not a configured plan", async () => {
    const t = setup().withIdentity({ subject: USER });
    await expect(
      t.action(api.billing.createCheckout, { lookupKey: "price_free_stuff" }),
    ).rejects.toThrow(/UNKNOWN_PLAN/);
  });

  it("rejects a portal session before the subject has a Billing Customer", async () => {
    const t = setup().withIdentity({ subject: USER });
    await expect(
      t.action(api.billing.createPortalSession, {}),
    ).rejects.toThrow(/NO_BILLING_CUSTOMER/);
  });
});

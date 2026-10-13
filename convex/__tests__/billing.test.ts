import { describe, expect, it } from "vitest";
import type Stripe from "stripe";
import {
  planCapabilities,
  purchaseGrants,
  purchaseSnapshot,
  reconcileGrants,
  withKnownLookupKeys,
  subscriptionGrants,
  subscriptionSnapshot,
  type ExistingGrant,
  type Plans,
  type PurchaseSnapshot,
  type SubscriptionSnapshot,
} from "../lib/billing";

const plans: Plans = {
  pro_monthly: ["pro.access", "reports.read"],
  team_addon: ["pro.access", "team.manage"],
  export_pack: ["todos.export"],
};

const HOUR = 60 * 60 * 1000;
const GRACE = 24 * HOUR;
// Unix seconds, as Stripe sends them.
const PERIOD_START = Date.parse("2026-10-01T00:00:00.000Z") / 1000;
const PERIOD_END = Date.parse("2026-11-01T00:00:00.000Z") / 1000;
const NOW_ISO = "2026-10-09T12:00:00.000Z";

function subscription(
  overrides: Partial<SubscriptionSnapshot> = {},
): SubscriptionSnapshot {
  return {
    id: "sub_1",
    customerId: "cus_1",
    status: "active",
    items: [
      {
        priceId: "price_pro",
        lookupKey: "pro_monthly",
        currentPeriodStart: PERIOD_START,
        currentPeriodEnd: PERIOD_END,
      },
    ],
    ...overrides,
  };
}

function purchase(overrides: Partial<PurchaseSnapshot> = {}): PurchaseSnapshot {
  return {
    checkoutSessionId: "cs_1",
    customerId: "cus_1",
    paymentStatus: "paid",
    amountTotal: 900,
    currency: "usd",
    items: [{ lookupKey: "export_pack", quantity: 1 }],
    ...overrides,
  };
}

const periodEndPlusGrace = new Date(PERIOD_END * 1000 + GRACE).toISOString();

describe("subscriptionGrants", () => {
  it.each(["active", "trialing"])(
    "grants a %s subscription's plan until period end plus grace",
    (status) => {
      expect(subscriptionGrants(subscription({ status }), plans, GRACE)).toEqual(
        [
          { capability: "pro.access", expires_at: periodEndPlusGrace },
          { capability: "reports.read", expires_at: periodEndPlusGrace },
        ],
      );
    },
  );

  it.each([
    "canceled",
    "unpaid",
    "incomplete",
    "incomplete_expired",
    "paused",
    "some_future_status",
  ])("grants nothing for a %s subscription", (status) => {
    expect(subscriptionGrants(subscription({ status }), plans, GRACE)).toEqual(
      [],
    );
  });

  it("keeps a past_due subscription only through grace from the unpaid period's start", () => {
    const until = new Date(PERIOD_START * 1000 + GRACE).toISOString();
    expect(
      subscriptionGrants(subscription({ status: "past_due" }), plans, GRACE),
    ).toEqual([
      { capability: "pro.access", expires_at: until },
      { capability: "reports.read", expires_at: until },
    ]);
  });

  it("ignores items whose lookup_key is missing or not a plan", () => {
    expect(
      subscriptionGrants(
        subscription({
          items: [
            { priceId: "price_x", lookupKey: null, currentPeriodStart: 0, currentPeriodEnd: PERIOD_END },
            { priceId: "price_x", lookupKey: "toString", currentPeriodStart: 0, currentPeriodEnd: PERIOD_END },
            { priceId: "price_x", lookupKey: "legacy_plan", currentPeriodStart: 0, currentPeriodEnd: PERIOD_END },
          ],
        }),
        plans,
        GRACE,
      ),
    ).toEqual([]);
  });

  it("unions items and keeps the latest expiry for a shared capability", () => {
    const laterEnd = PERIOD_END + 3600;
    const later = new Date(laterEnd * 1000 + GRACE).toISOString();
    expect(
      subscriptionGrants(
        subscription({
          items: [
            { priceId: "price_team", lookupKey: "team_addon", currentPeriodStart: PERIOD_START, currentPeriodEnd: laterEnd },
            { priceId: "price_pro", lookupKey: "pro_monthly", currentPeriodStart: PERIOD_START, currentPeriodEnd: PERIOD_END },
          ],
        }),
        plans,
        GRACE,
      ),
    ).toEqual([
      { capability: "pro.access", expires_at: later },
      { capability: "reports.read", expires_at: periodEndPlusGrace },
      { capability: "team.manage", expires_at: later },
    ]);
  });
});

describe("purchaseGrants", () => {
  it("grants a paid purchase's capabilities without expiry", () => {
    expect(purchaseGrants(purchase(), plans)).toEqual([
      { capability: "todos.export", expires_at: null },
    ]);
  });

  it("treats a fully discounted checkout as paid", () => {
    expect(
      purchaseGrants(purchase({ paymentStatus: "no_payment_required" }), plans),
    ).toEqual([{ capability: "todos.export", expires_at: null }]);
  });

  it("grants nothing until a delayed payment succeeds", () => {
    expect(purchaseGrants(purchase({ paymentStatus: "unpaid" }), plans)).toEqual(
      [],
    );
  });

  it("dedupes capabilities across items and skips unknown prices", () => {
    expect(
      purchaseGrants(
        purchase({
          items: [
            { lookupKey: "export_pack", quantity: 2 },
            { lookupKey: "team_addon", quantity: 1 },
            { lookupKey: "pro_monthly", quantity: 1 },
            { lookupKey: null, quantity: 1 },
            { lookupKey: "gift_card", quantity: 1 },
          ],
        }),
        plans,
      ),
    ).toEqual([
      { capability: "pro.access", expires_at: null },
      { capability: "reports.read", expires_at: null },
      { capability: "team.manage", expires_at: null },
      { capability: "todos.export", expires_at: null },
    ]);
  });
});

describe("reconcileGrants", () => {
  function row(
    id: string,
    overrides: Partial<ExistingGrant<string>> = {},
  ): ExistingGrant<string> {
    return {
      _id: id,
      capability: "pro.access",
      expires_at: periodEndPlusGrace,
      revoked_at: null,
      ...overrides,
    };
  }

  it("inserts every desired grant when none exist", () => {
    const desired = [{ capability: "pro.access", expires_at: periodEndPlusGrace }];
    expect(reconcileGrants([], desired, NOW_ISO)).toEqual({
      inserts: desired,
      patches: [],
    });
  });

  it("changes nothing when rows already match (idempotent)", () => {
    expect(
      reconcileGrants(
        [row("g1")],
        [{ capability: "pro.access", expires_at: periodEndPlusGrace }],
        NOW_ISO,
      ),
    ).toEqual({ inserts: [], patches: [] });
  });

  it("extends a row in place on renewal", () => {
    const renewed = "2026-12-02T00:00:00.000Z";
    expect(
      reconcileGrants(
        [row("g1")],
        [{ capability: "pro.access", expires_at: renewed }],
        NOW_ISO,
      ),
    ).toEqual({
      inserts: [],
      patches: [{ _id: "g1", expires_at: renewed, revoked_at: null }],
    });
  });

  it("revokes rows that are no longer desired, once", () => {
    const changes = reconcileGrants(
      [row("g1"), row("g2", { capability: "old.cap", revoked_at: NOW_ISO })],
      [],
      NOW_ISO,
    );
    expect(changes).toEqual({
      inserts: [],
      patches: [{ _id: "g1", expires_at: periodEndPlusGrace, revoked_at: NOW_ISO }],
    });
  });

  it("restores a revoked row that is desired again", () => {
    expect(
      reconcileGrants(
        [row("g1", { revoked_at: "2026-10-05T00:00:00.000Z" })],
        [{ capability: "pro.access", expires_at: periodEndPlusGrace }],
        NOW_ISO,
      ),
    ).toEqual({
      inserts: [],
      patches: [{ _id: "g1", expires_at: periodEndPlusGrace, revoked_at: null }],
    });
  });

  it("revokes duplicate rows for the same capability", () => {
    expect(
      reconcileGrants(
        [row("g1"), row("g2")],
        [{ capability: "pro.access", expires_at: periodEndPlusGrace }],
        NOW_ISO,
      ),
    ).toEqual({
      inserts: [],
      patches: [{ _id: "g2", expires_at: periodEndPlusGrace, revoked_at: NOW_ISO }],
    });
  });

  it("applying its own result reaches a fixed point", () => {
    const desired = [
      { capability: "pro.access", expires_at: periodEndPlusGrace },
      { capability: "reports.read", expires_at: periodEndPlusGrace },
    ];
    const first = reconcileGrants([row("g1", { revoked_at: NOW_ISO })], desired, NOW_ISO);
    const after: ExistingGrant<string>[] = [
      ...first.patches.map((patch) => ({ ...patch, capability: "pro.access" })),
      ...first.inserts.map((grant, i) => ({ ...grant, _id: `new${i}`, revoked_at: null })),
    ];
    expect(reconcileGrants(after, desired, NOW_ISO)).toEqual({
      inserts: [],
      patches: [],
    });
  });
});

describe("withKnownLookupKeys", () => {
  it("fills a missing lookup_key from a known price and leaves others alone", () => {
    const snapshot = subscription({
      items: [
        { priceId: "price_old", lookupKey: null, currentPeriodStart: PERIOD_START, currentPeriodEnd: PERIOD_END },
        { priceId: "price_new", lookupKey: "team_addon", currentPeriodStart: PERIOD_START, currentPeriodEnd: PERIOD_END },
        { priceId: "price_unseen", lookupKey: null, currentPeriodStart: PERIOD_START, currentPeriodEnd: PERIOD_END },
      ],
    });
    const known = new Map([
      ["price_old", "pro_monthly"],
      ["price_new", "export_pack"],
    ]);
    expect(
      withKnownLookupKeys(snapshot, known).items.map((item) => item.lookupKey),
    ).toEqual(["pro_monthly", "team_addon", null]);
  });

  it("keeps a transferred-away price granting its plan", () => {
    const transferred = subscription({
      items: [
        { priceId: "price_old", lookupKey: null, currentPeriodStart: PERIOD_START, currentPeriodEnd: PERIOD_END },
      ],
    });
    expect(subscriptionGrants(transferred, plans, GRACE)).toEqual([]);
    expect(
      subscriptionGrants(
        withKnownLookupKeys(transferred, new Map([["price_old", "pro_monthly"]])),
        plans,
        GRACE,
      ),
    ).toEqual([
      { capability: "pro.access", expires_at: periodEndPlusGrace },
      { capability: "reports.read", expires_at: periodEndPlusGrace },
    ]);
  });
});

describe("planCapabilities", () => {
  it("returns undefined for inherited property names", () => {
    expect(planCapabilities(plans, "constructor")).toBeUndefined();
    expect(planCapabilities(plans, "export_pack")).toEqual(["todos.export"]);
  });
});

describe("Stripe object snapshots", () => {
  it("reads lookup keys and item periods from a subscription", () => {
    const stripeSubscription = {
      id: "sub_1",
      customer: { id: "cus_1" },
      status: "active",
      items: {
        data: [
          {
            price: { id: "price_pro", lookup_key: "pro_monthly" },
            current_period_start: PERIOD_START,
            current_period_end: PERIOD_END,
          },
        ],
      },
    } as unknown as Stripe.Subscription;
    expect(subscriptionSnapshot(stripeSubscription)).toEqual(subscription());
  });

  it("maps a one-time checkout with expanded line items", () => {
    const session = {
      id: "cs_1",
      mode: "payment",
      customer: "cus_1",
      payment_status: "paid",
      amount_total: 900,
      currency: "usd",
      line_items: {
        data: [{ price: { lookup_key: "export_pack" }, quantity: 1 }],
      },
    } as unknown as Stripe.Checkout.Session;
    expect(purchaseSnapshot(session)).toEqual(purchase());
  });

  it("keeps the plan chosen at checkout after its lookup_key moves", () => {
    const session = {
      id: "cs_1",
      mode: "payment",
      customer: "cus_1",
      payment_status: "paid",
      amount_total: 900,
      currency: "usd",
      metadata: { lookup_key: "export_pack" },
      line_items: {
        data: [{ price: { lookup_key: null }, quantity: 1 }],
      },
    } as unknown as Stripe.Checkout.Session;
    const snapshot = purchaseSnapshot(session);
    expect(snapshot).toEqual(purchase());
    expect(purchaseGrants(snapshot!, plans)).toEqual([
      { capability: "todos.export", expires_at: null },
    ]);
  });

  it("ignores subscription checkouts and sessions without a customer", () => {
    const base = {
      id: "cs_1",
      payment_status: "paid",
      amount_total: 0,
      currency: "usd",
    };
    expect(
      purchaseSnapshot({
        ...base,
        mode: "subscription",
        customer: "cus_1",
      } as unknown as Stripe.Checkout.Session),
    ).toBeNull();
    expect(
      purchaseSnapshot({
        ...base,
        mode: "payment",
        customer: null,
      } as unknown as Stripe.Checkout.Session),
    ).toBeNull();
  });
});

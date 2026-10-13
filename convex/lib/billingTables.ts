import { defineTable } from "convex/server";
import { v } from "convex/values";
import { subjectTypeValidator } from "./capabilityTables";

// Template-owned table definitions for the Stripe billing adapter. Include
// them with `...billingTables` in convex/schema.ts (see convex/BILLING.md).
// Stripe's own objects (customers, subscriptions, payments, invoices) live in
// the @convex-dev/stripe component's tables; these only add what the app
// needs on top: which Subject a Stripe customer bills, and what was bought.

export const billingTables = {
  // One Stripe customer per Subject. Written before the first checkout.
  billing_customers: defineTable({
    subject_type: subjectTypeValidator,
    subject_id: v.string(),
    stripe_customer_id: v.string(),
    created_at: v.string(),
  })
    .index("by_subject_type_and_subject_id", ["subject_type", "subject_id"])
    .index("by_stripe_customer_id", ["stripe_customer_id"]),

  // Every Stripe price seen carrying a plan's lookup_key. Moving a
  // lookup_key to a new price clears it from the old one, so subscriptions
  // still on the old price resolve their plan from here.
  billing_prices: defineTable({
    stripe_price_id: v.string(),
    lookup_key: v.string(),
    updated_at: v.string(),
  }).index("by_stripe_price_id", ["stripe_price_id"]),

  // One row per paid one-time Checkout Session.
  purchases: defineTable({
    subject_type: subjectTypeValidator,
    subject_id: v.string(),
    stripe_checkout_session_id: v.string(),
    stripe_customer_id: v.string(),
    lookup_keys: v.array(v.string()),
    amount_total: v.union(v.number(), v.null()),
    currency: v.union(v.string(), v.null()),
    created_at: v.string(),
  })
    .index("by_subject_type_and_subject_id", ["subject_type", "subject_id"])
    .index("by_stripe_checkout_session_id", ["stripe_checkout_session_id"]),
};

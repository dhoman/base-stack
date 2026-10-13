import type { MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";

// App-owned billing settings for the Stripe billing adapter. Seeded once by
// template sync (add-only) and never overwritten downstream. Which prices
// grant which capabilities lives in `plans` in convex/capabilities.config.ts.
// Server-only: this file is not bundled into the browser.

const HOUR_MS = 60 * 60 * 1000;

export const billingConfig = {
  // Subscription grants last until the current period ends plus this much,
  // so a renewal webhook that arrives a little late does not cut access.
  subscriptionGracePeriodMs: 24 * HOUR_MS,
  // App paths Stripe redirects to, joined to APP_URL on the Convex deployment.
  successPath: "/protected/billing/success?session_id={CHECKOUT_SESSION_ID}",
  cancelPath: "/protected/billing/cancel",
  portalReturnPath: "/protected/billing",
};

/**
 * Runs once per paid one-time purchase, in the same transaction that records
 * it and writes its grants. Cart, inventory and fulfilment are app-owned:
 * schedule follow-up work from here (ctx.scheduler.runAfter) rather than
 * calling external services directly. Throwing rolls the purchase back and
 * Stripe retries the webhook.
 */
export const onPurchaseCompleted: (
  ctx: MutationCtx,
  purchase: Doc<"purchases">,
) => Promise<void> = async () => {};

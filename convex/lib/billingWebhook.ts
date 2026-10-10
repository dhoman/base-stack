import type { RegisterRoutesConfig } from "@convex-dev/stripe";
import type { GenericActionCtx, GenericDataModel } from "convex/server";
import Stripe from "stripe";
import { internal } from "../_generated/api";
import { purchaseSnapshot, subscriptionSnapshot } from "./billing";

// Webhook wiring for the Stripe billing adapter. The @convex-dev/stripe
// component verifies the signature and syncs its tables first, then calls
// these handlers. Register them in convex/http.ts:
//
//   registerRoutes(http, components.stripe, stripeWebhookConfig);
//
// Each handler re-reads the object from Stripe instead of trusting the event
// payload, so events delivered late or out of order apply the current state.
// A handler that throws makes the route return 500, and Stripe retries.
// Template-owned (`replace` sync). See convex/BILLING.md.

type Ctx = GenericActionCtx<GenericDataModel>;

function stripeSdk(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error("STRIPE_SECRET_KEY is not set on the Convex deployment");
  }
  return new Stripe(key);
}

async function syncSubscription(ctx: Ctx, subscriptionId: string): Promise<void> {
  const subscription = await stripeSdk().subscriptions.retrieve(subscriptionId);
  await ctx.runMutation(internal.billing.applySubscription, {
    subscription: subscriptionSnapshot(subscription),
  });
}

async function syncCheckout(ctx: Ctx, sessionId: string): Promise<void> {
  const session = await stripeSdk().checkout.sessions.retrieve(sessionId, {
    expand: ["line_items"],
  });
  const purchase = purchaseSnapshot(session);
  if (purchase) {
    await ctx.runMutation(internal.billing.applyPurchase, { purchase });
  }
}

export const STRIPE_WEBHOOK_PATH = "/stripe/webhook";

export const stripeWebhookConfig: RegisterRoutesConfig = {
  webhookPath: STRIPE_WEBHOOK_PATH,
  events: {
    "customer.subscription.created": (ctx, event) =>
      syncSubscription(ctx, event.data.object.id),
    "customer.subscription.updated": (ctx, event) =>
      syncSubscription(ctx, event.data.object.id),
    "customer.subscription.deleted": (ctx, event) =>
      syncSubscription(ctx, event.data.object.id),
    "customer.subscription.paused": (ctx, event) =>
      syncSubscription(ctx, event.data.object.id),
    "customer.subscription.resumed": (ctx, event) =>
      syncSubscription(ctx, event.data.object.id),
    "checkout.session.completed": (ctx, event) =>
      syncCheckout(ctx, event.data.object.id),
    // Delayed payment methods (bank debits) complete the session unpaid.
    "checkout.session.async_payment_succeeded": (ctx, event) =>
      syncCheckout(ctx, event.data.object.id),
  },
};

import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { Webhook } from "svix";
// feature:billing-stripe:start
// Template sync keeps this block only for apps with the billing-stripe Feature.
import { registerRoutes } from "@convex-dev/stripe";
import { components } from "./_generated/api";
import { stripeWebhookConfig } from "./lib/billingWebhook";
// feature:billing-stripe:end

type ClerkEmailAddress = { id: string; email_address: string };

type ClerkUser = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  primary_email_address_id: string | null;
  email_addresses: ClerkEmailAddress[];
};

type ClerkWebhookEvent =
  | { type: "user.created" | "user.updated"; data: ClerkUser }
  | { type: "user.deleted"; data: { id: string } };

function primaryEmail(user: ClerkUser): string | null {
  const primary = user.email_addresses.find(
    (e) => e.id === user.primary_email_address_id,
  );
  return (primary ?? user.email_addresses[0])?.email_address ?? null;
}

function fullName(user: ClerkUser): string | null {
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ").trim();
  return name.length > 0 ? name : null;
}

async function verifyClerkWebhook(
  req: Request,
): Promise<ClerkWebhookEvent | null> {
  const secret = process.env.CLERK_WEBHOOK_SECRET;
  if (!secret) {
    throw new Error("CLERK_WEBHOOK_SECRET is not set on the Convex deployment");
  }

  const payload = await req.text();
  const svixHeaders = {
    "svix-id": req.headers.get("svix-id") ?? "",
    "svix-timestamp": req.headers.get("svix-timestamp") ?? "",
    "svix-signature": req.headers.get("svix-signature") ?? "",
  };

  try {
    return new Webhook(secret).verify(payload, svixHeaders) as ClerkWebhookEvent;
  } catch (err) {
    console.error("Clerk webhook verification failed", err);
    return null;
  }
}

const handleClerkWebhook = httpAction(async (ctx, req) => {
  const event = await verifyClerkWebhook(req);
  if (!event) {
    return new Response("Invalid signature", { status: 400 });
  }

  switch (event.type) {
    case "user.created":
    case "user.updated":
      await ctx.runMutation(internal.users.upsertFromClerk, {
        clerkUserId: event.data.id,
        email: primaryEmail(event.data),
        name: fullName(event.data),
      });
      break;
    case "user.deleted":
      await ctx.runMutation(internal.users.deleteFromClerk, {
        clerkUserId: event.data.id,
      });
      break;
    default:
      // Ignore other event types.
      break;
  }

  return new Response(null, { status: 200 });
});

const http = httpRouter();

http.route({
  path: "/clerk-webhook",
  method: "POST",
  handler: handleClerkWebhook,
});

// feature:billing-stripe:start
// Stripe billing adapter: POST /stripe/webhook (see convex/BILLING.md).
registerRoutes(http, components.stripe, stripeWebhookConfig);

// feature:billing-stripe:end
export default http;

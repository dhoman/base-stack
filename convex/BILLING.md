# Stripe billing

The Stripe billing adapter has one job. It turns Stripe state into capability
Grants (`entitlement_grants` rows with `source: "subscription"` or
`"purchase"`). App code never asks Stripe whether someone paid. It calls
`requireCapability(ctx, "pro.access")`, and the answer is the same whether the
capability came from a role, a subscription, a purchase or a manual grant. See
[`CAPABILITIES.md`](CAPABILITIES.md) for the capabilities core.

The adapter is optional. Downstream apps get it by adding the `billing-stripe`
Feature to their entry in `.template-sync/downstream-repos.json`.

## Terms

- A **Plan** is a Stripe price `lookup_key` listed in `plans` in
  `convex/capabilities.config.ts`, with the capabilities it grants. Stripe holds
  the price, product name and amount. The config holds only the mapping.
- A **Billing Customer** is the Stripe customer that pays for one Subject. The
  `billing_customers` table links them, and the adapter creates the customer
  on the Subject's first checkout.
- A **Purchase** is a paid one-time Checkout Session, recorded in `purchases`.

## How Stripe state becomes Grants

The `@convex-dev/stripe` component receives the webhook. It verifies the
signature and syncs its own `customers`, `subscriptions`, `payments`,
`invoices` and `checkout_sessions` tables. Then it calls the adapter's
handlers in `convex/lib/billingWebhook.ts`. Each handler fetches the object
from Stripe again, because webhooks can arrive late or out of order and the
current object is the only state worth applying. It then calls an internal
mutation that maps the object to Grants with the pure functions in
`convex/lib/billing.ts`.

| Stripe state | Grants for that source_ref |
| --- | --- |
| Subscription `active` or `trialing` | Each item's plan capabilities, expiring at the item's `current_period_end` plus `subscriptionGracePeriodMs` (default 24 hours) |
| Subscription `past_due` | Kept until the start of the unpaid period plus the grace period, then they lapse |
| Subscription `canceled`, `unpaid`, `incomplete`, `incomplete_expired`, `paused`, or any status Stripe adds later | Revoked (`revoked_at` set) |
| One-time Checkout paid, or fully discounted | The plan's capabilities, no expiry. A Purchase row is written and `onPurchaseCompleted` runs once |
| One-time Checkout completed but unpaid (bank debits) | Nothing until `checkout.session.async_payment_succeeded` |

Grants are keyed by `(source, source_ref)`. `source_ref` holds the
subscription ID or the Checkout Session ID. The mapping patches existing rows
in place, one per capability, so a redelivered webhook writes nothing new and a
renewal moves the expiry of the same row. A subscription that comes back from
`unpaid` to `active` has its revoked rows restored. Prices whose `lookup_key`
is missing or not in `plans` grant nothing.

`cancel_at_period_end` needs no special case. The subscription stays `active`
until the period ends, then Stripe sends `customer.subscription.deleted` and
the grants are revoked.

## Files

| File | Owner | Sync |
| --- | --- | --- |
| `convex/lib/billing.ts` | template | `replace` |
| `convex/lib/billingTables.ts` | template | `replace` |
| `convex/lib/billingWebhook.ts` | template | `replace` |
| `convex/billing.ts` | template | `replace` |
| `convex/BILLING.md` | template | `replace` |
| `convex/__tests__/billing.test.ts`, `billing-grants.test.ts` | template | `replace` |
| `components/billing/*` | template | `replace` |
| `convex/billing.config.ts` | app | `merge-add-only`, seeded once |
| `app/pricing/page.tsx`, `app/protected/billing/**` | app | `merge-add-only`, seeded once |
| `plans` in `convex/capabilities.config.ts` | app | already app-owned |
| `convex/schema.ts`, `convex/convex.config.ts`, `convex/http.ts` | app | edit by hand (below) |

All rules carry `"features": ["billing-stripe"]`.

## Setup in a downstream app

Template sync adds the files above. It does not touch `package.json`
dependencies, `schema.ts` or `convex.config.ts`, and it skips `http.ts` once
you have changed it. Make these edits yourself.

1. Install the packages:

   ```bash
   npm install @convex-dev/stripe stripe
   ```

2. Register the component in `convex/convex.config.ts`:

   ```ts
   import stripe from "@convex-dev/stripe/convex.config.js";

   app.use(stripe);
   ```

3. Add the tables to `convex/schema.ts`, next to `capabilityTables`:

   ```ts
   import { billingTables } from "./lib/billingTables";

   export default defineSchema({
     ...capabilityTables,
     ...billingTables,
     // your tables
   });
   ```

4. Register the webhook route in `convex/http.ts`. The `convex-http` rule
   marks these lines `// feature:billing-stripe:start` / `:end`, so an app
   that has no `http.ts` yet receives them, and apps without the Feature never
   do. Every other app adds them by hand, because sync skips an `http.ts` that
   differs from the template. Add the imports at the top and the call after
   `const http = httpRouter();`:

   ```ts
   import { registerRoutes } from "@convex-dev/stripe";
   import { components } from "./_generated/api";
   import { stripeWebhookConfig } from "./lib/billingWebhook";

   registerRoutes(http, components.stripe, stripeWebhookConfig);
   ```

   If `http.ts` already imports `internal` from `./_generated/api`, add
   `components` to that import instead. The route is `POST /stripe/webhook`.

5. Fill in `plans` in `convex/capabilities.config.ts` and check
   `convex/billing.config.ts` (grace period and redirect paths).

6. Link to `/pricing` and `/protected/billing` from your navigation.

## Environment

All three live on the Convex deployment, not in `.env.local`:

```bash
npx convex env set STRIPE_SECRET_KEY sk_test_...
npx convex env set STRIPE_WEBHOOK_SECRET whsec_...
npx convex env set APP_URL http://localhost:3000
```

`APP_URL` is the app's public origin. Checkout and the Customer Portal
redirect back to paths under it, and they are built on the server so a caller
cannot choose where Stripe sends the user. Use `--prod` and `sk_live_`
values for production.

## Stripe dashboard

1. **Catalog.** Create a product and price for each plan, and give each price
   the `lookup_key` you used in `plans` (Product, then the price's "Lookup
   key" field). Recurring prices start subscriptions and one-time prices start
   payments. To change a price, create a new one and move the lookup key onto
   it with "Transfer lookup key". No price IDs appear in code. Existing
   subscribers stay on the old price, which no longer has a lookup key, so the
   adapter records each price ID the first time it sees it with a plan's key
   (`billing_prices`) and keeps resolving the old price to that plan. A
   subscription whose price lost its key before the adapter ever saw it
   (one created before you installed billing) has no record and grants
   nothing, so let existing subscriptions sync once before transferring keys.
2. **Customer Portal.** Settings, Billing, Customer portal. Turn on what
   customers may do (cancel, switch plans, update payment methods) and save.
   Stripe refuses to create portal sessions until it is saved once in each
   mode.
3. **Webhook.** Add an endpoint at
   `https://<deployment>.convex.site/stripe/webhook` and copy its signing
   secret into `STRIPE_WEBHOOK_SECRET`. Subscribe it to the component's events
   (see the [component README](https://github.com/get-convex/convex-stripe#4-configure-stripe-webhooks))
   plus `checkout.session.async_payment_succeeded`,
   `customer.subscription.paused` and `customer.subscription.resumed`.
4. **Coupons.** Create a Coupon (Product catalog, Coupons), then a Promotion
   Code for it. Checkout always shows the promotion code field
   (`allow_promotion_codes: true`). The adapter has no coupon logic of its
   own. A discount changes what Stripe charges, not what the plan grants.

## Tax

Stripe Tax is off: Checkout is created without `automatic_tax`, and Stripe is
not a merchant of record here, so you are responsible for collecting and
remitting sales tax or VAT. To turn on Stripe Tax, register in the dashboard
(Settings, Tax), give products a tax code, and add
`automatic_tax: { enabled: true }` to the `params` passed to
`createCheckoutSession` in `convex/billing.ts`. Stripe also needs the
customer's address, so add `customer_update: { address: "auto" }` too.

## Using it in the app

```ts
// Convex: the only check that matters.
await requireCapability(ctx, "pro.access");

// React: hide or disable UI. Cosmetic only.
const isPro = useCapability("pro.access");
```

From React, `api.billing.createCheckout({ lookupKey })` returns a Checkout URL
and `api.billing.createPortalSession({})` returns a portal URL. Both take the
Subject from auth. `createCheckout` only accepts lookup keys listed in `plans`.
`api.billing.getMyBilling` returns the caller's subscriptions and purchases,
and `api.billing.listPlans` returns the configured plans priced from Stripe.

### After a purchase

`onPurchaseCompleted` in `convex/billing.config.ts` runs inside the mutation
that records the Purchase, once per Checkout Session. Cart, inventory and
fulfilment are app-owned. Schedule them from the hook with
`ctx.scheduler.runAfter`. If the hook throws, the Purchase and its grants roll
back and Stripe retries the webhook.

## Testing locally

```bash
npx convex dev                     # or: npx convex dev --local
stripe listen \
  --events checkout.session.completed,checkout.session.async_payment_succeeded,customer.created,customer.updated,customer.deleted,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,customer.subscription.paused,customer.subscription.resumed,invoice.created,invoice.finalized,invoice.updated,invoice.paid,invoice.payment_failed,payment_intent.succeeded,payment_intent.payment_failed \
  --forward-to "$NEXT_PUBLIC_CONVEX_SITE_URL/stripe/webhook"
```

Recent Stripe CLI versions refuse to start without `--events`. `stripe listen`
prints a `whsec_` secret, and `stripe listen --print-secret` prints it again. Set it as
`STRIPE_WEBHOOK_SECRET` on the dev deployment. Pay with card `4242 4242 4242
4242`, any future expiry and any CVC. To test a lapsed renewal, use a
[test clock](https://docs.stripe.com/billing/testing/test-clocks).

## Not handled

- **Refunds and disputes** do not revoke purchase grants. If a refund should
  remove access, handle `charge.refunded` in `stripeWebhookConfig` and revoke
  the grants for that Checkout Session.
- **Per-org billing.** Subjects are always users today. Billing goes through
  `getSubject` and stores `subject_type`, so moving to orgs means changing
  `getSubject` and who may open checkout, not the mapping.
- **Seats and quantities** are recorded but grant nothing extra.
- **`listPlans`** calls Stripe on every request to `/pricing`. Cache it if that
  page gets real traffic.

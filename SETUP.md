# Clerk + Convex Setup (Development → Production)

The canonical guide for standing up a new app from this template. Covers every
Clerk and Convex step for both local dev and a Coolify production deploy.

For a fast local-only start, see [GETTING_STARTED.md](./GETTING_STARTED.md).
This document is the complete reference.

---

## How the pieces fit

The browser talks to **Convex directly** over a reactive WebSocket
(`useQuery`/`useMutation`) — there is no REST/API layer. Auth flows like this:

```
Clerk (issues JWT via "convex" template)
   │  session token
   ▼
Browser  ──reactive subscription──▶  Convex
   ▲                                    │  verifies JWT against
   │  Clerk session cookie              │  CLERK_JWT_ISSUER_DOMAIN
   ▼                                    ▼  (convex/auth.config.ts)
Next.js server (proxy + auth())       Convex functions read
protects routes only                  ctx.auth.getUserIdentity()
```

Two independent systems get deployed:

1. **Convex functions** — pushed to a hosted Convex deployment with
   `npx convex deploy` (dev happens automatically via `convex dev`).
2. **The Next.js app** — built into a Docker image and deployed by Coolify.

They are linked only by `NEXT_PUBLIC_CONVEX_URL` (which Convex deployment the
browser connects to) and the shared Clerk instance.

---

## Configuration has three homes — this is the #1 source of bugs

| Variable | Home | Needed when | How to set it |
|---|---|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | **Next.js build** (baked into browser JS) | `next build` | Coolify **Build Variable** → Docker build arg |
| `NEXT_PUBLIC_CONVEX_URL` | **Next.js build** (baked into browser JS) | `next build` | Coolify **Build Variable** → Docker build arg |
| `NEXT_PUBLIC_APP_URL` | **Next.js build** (metadata origin) | `next build` | Coolify **Build Variable** → Docker build arg |
| `CLERK_SECRET_KEY` | **Next.js runtime** (server only) | request time | Coolify **runtime Environment Variable** |
| `CLERK_JWT_ISSUER_DOMAIN` | **Convex deployment** | Convex verifies auth | `npx convex env set` |
| `CLERK_WEBHOOK_SECRET` | **Convex deployment** | webhook (optional) | `npx convex env set` |
| `OWNER_CLERK_USER_IDS` | **Convex deployment** | owner bootstrap via webhook (optional) | `npx convex env set` |
| `STRIPE_SECRET_KEY` | **Convex deployment** | Stripe billing (optional) | `npx convex env set` |
| `STRIPE_WEBHOOK_SECRET` | **Convex deployment** | Stripe webhook (optional) | `npx convex env set` |
| `APP_URL` | **Convex deployment** | Stripe Checkout/portal redirects (optional); same value as `NEXT_PUBLIC_APP_URL` | `npx convex env set` |
| `CONVEX_DEPLOY_KEY` | **CI / build host** | `npx convex deploy` | CI secret / shell env |

Legacy/unused by app code after the reactive refactor: `CONVEX_URL`,
`CONVEX_DEPLOYMENT` (the latter is still written to `.env.local` and used by the
Convex **CLI** locally to pick the dev deployment).

### The two rules people trip on

1. **`NEXT_PUBLIC_*` are compile-time, not runtime.** They are inlined into the
   client bundle during `next build`. A value provided only at *runtime* never
   reaches the browser. On Coolify they must be **Build Variables** (so they're
   present as `--build-arg` when the image builds). Changing one requires a
   **rebuild**, not just a restart. The `Dockerfile` declares them as `ARG` and
   hard-fails the build if they're missing.

2. **Coolify does not read a committed `.env.production`.** Only values you enter
   in the Coolify UI (Build Variables + Environment Variables) are injected. A
   `.env.production` file in the repo does nothing on Coolify.

---

## Part A — Development

### A1. Prerequisites
- Node 20+, npm
- A [Clerk](https://clerk.com) account and a [Convex](https://convex.dev) account
- `npx convex` (bundled via the `convex` dependency — no global install needed)

### A2. Clerk (development instance)
1. Create an application in the Clerk dashboard. Clerk gives you a **development**
   instance with keys `pk_test_…` / `sk_test_…` and a Frontend API domain like
   `your-subdomain.clerk.accounts.dev`.
2. **JWT Templates → New template → Convex.** Save. Copy the **Issuer** URL
   (`https://your-subdomain.clerk.accounts.dev`). The template must be named
   `convex` — it sets `aud: "convex"`, matching `applicationID: "convex"` in
   `convex/auth.config.ts`.

### A3. Convex (development deployment)
Run once and log in when prompted:
```bash
npx convex dev
```
This creates a `dev:<name>` deployment and writes `CONVEX_DEPLOYMENT` +
`NEXT_PUBLIC_CONVEX_URL` into `.env.local`. Leave it running (or use
`npm run dev:all`) — it hot-pushes `convex/` and regenerates `convex/_generated/`.

### A4. Point the dev Convex deployment at Clerk
```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://your-subdomain.clerk.accounts.dev
```

### A5. `.env.local`
```bash
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_xxx
CLERK_SECRET_KEY=sk_test_xxx

# Written by `npx convex dev`:
CONVEX_DEPLOYMENT=dev:your-deployment
NEXT_PUBLIC_CONVEX_URL=https://your-deployment.convex.cloud
```

### A6. (Optional) User-sync webhook — dev
Mirrors Clerk users into the `profiles` table. Not required for the todo app.
1. Clerk **Webhooks → Add Endpoint**:
   `https://your-deployment.convex.site/clerk-webhook` (note `.site`)
2. Subscribe to `user.created`, `user.updated`, `user.deleted`. Create it.
3. Copy the signing secret and set it on Convex:
   ```bash
   npx convex env set CLERK_WEBHOOK_SECRET whsec_xxx
   ```
The endpoint is on Convex's hosted `.site` domain, so Clerk reaches it in local
dev with **no tunnel/ngrok** needed.

### A7. Run
```bash
npm run dev:all       # Next.js + Convex watcher together
```
Open `http://localhost:3000/protected`. Open it in two tabs and add a task in one
— it appears in the other live.

---

## Part B — Production (Coolify)

### B1. Clerk (production instance)
A Clerk **production** instance is separate from development — its own
`pk_live_…` / `sk_live_…` keys and its own issuer domain (typically
`clerk.yourdomain.com`, requiring the DNS records Clerk lists).
1. Create/activate the production instance and complete DNS.
2. Recreate the **`convex` JWT template** in the production instance and copy its
   Issuer URL.

> For a quick staging deploy you *can* reuse the development Clerk instance and
> its `pk_test`/`sk_test` keys — just use that issuer everywhere below.

### B2. Convex (production deployment)
1. In the Convex dashboard, open the project's **Production** deployment and copy
   its URL (`https://<prod>.convex.cloud`) and a **Deploy Key**
   (Settings → Deploy Keys).
2. Set the production deployment's env vars:
   ```bash
   npx convex env set --prod CLERK_JWT_ISSUER_DOMAIN https://<prod-clerk-issuer>
   npx convex env set --prod CLERK_WEBHOOK_SECRET whsec_prod_xxx   # if using webhook
   # If using Stripe billing (see convex/BILLING.md):
   npx convex env set --prod STRIPE_SECRET_KEY sk_live_xxx
   npx convex env set --prod STRIPE_WEBHOOK_SECRET whsec_xxx     # from the prod webhook endpoint
   npx convex env set --prod APP_URL https://your-app.com
   ```

### B3. Deploy Convex functions to production
Run wherever you have `CONVEX_DEPLOY_KEY` (CI step or your shell):
```bash
CONVEX_DEPLOY_KEY=<prod-deploy-key> npx convex deploy
```
This pushes `convex/` (schema + functions) to the prod deployment and applies
schema/index changes. Do this **before** (or alongside) the app deploy so the
frontend never points at functions that don't exist yet.

### B4. Clerk production webhook (optional)
In the **production** Clerk instance, add a webhook to
`https://<prod>.convex.site/clerk-webhook` with the same three `user.*` events.
Its signing secret is what you set as `CLERK_WEBHOOK_SECRET --prod` in B2.

### B5. Configure the app in Coolify
In the Coolify service, set (these do **not** come from a repo file):

**Build Variables** (compiled into the browser bundle — must exist at build):
| Key | Value |
|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `pk_live_xxx` |
| `NEXT_PUBLIC_CONVEX_URL` | `https://<prod>.convex.cloud` |
| `NEXT_PUBLIC_APP_URL` | `https://your-app.com` |

**Environment Variables** (runtime, server-only):
| Key | Value |
|---|---|
| `CLERK_SECRET_KEY` | `sk_live_xxx` |

The `Dockerfile` and `docker-compose.prod.yml` already wire the three
`NEXT_PUBLIC_*` build args through to `next build`. If a
build variable is missing, the Docker build fails fast with an explicit error.

### B6. Deploy & verify
1. Trigger the Coolify build/deploy (it builds the standalone Docker image).
2. Visit the site, sign in with Clerk, open `/protected` in two tabs → confirm
   live updates.
3. If using the webhook: sign up a user (or fire a Clerk test event) → check the
   `profiles` table in the Convex prod dashboard.

### Deploy order recap
1. `npx convex env set --prod …` (once, or when auth config changes)
2. `npx convex deploy` (Convex functions)
3. Coolify build + deploy (Next.js app with prod build variables)

---

## Migrations

- **Schema/indexes** (`convex/schema.ts`) are applied automatically by
  `convex dev` (dev) and `convex deploy` (prod).
- **Data migrations** live in `convex/migrations.ts`. Run against prod with:
  ```bash
  npm run convex:migrate:prod
  ```

---

## Capabilities (authorization)

Convex functions gate actions with `requireCapability(ctx, "domain.action")`.
Roles in `convex/capabilities.config.ts` and rows in `entitlement_grants` grant
capabilities. To make yourself owner, run
`npx convex run [--prod] capabilities:grantRole '{"subjectId": "<clerk user id>", "role": "owner"}'`
or set `OWNER_CLERK_USER_IDS`. See [`convex/CAPABILITIES.md`](convex/CAPABILITIES.md).

---

## Billing (Stripe, optional)

`/pricing` lists the plans in `plans` in `convex/capabilities.config.ts`, priced
from Stripe by `lookup_key`. Checkout and the Stripe Customer Portal start from
there and from `/protected/billing`. Stripe webhooks become capability grants,
so paid features are gated with `requireCapability` like everything else.

Set these on the Convex deployment (add `--prod` for production):

```bash
npx convex env set STRIPE_SECRET_KEY sk_test_...
npx convex env set STRIPE_WEBHOOK_SECRET whsec_...
npx convex env set APP_URL http://localhost:3000
```

In Stripe, create a price for each plan with a matching lookup key, save the
Customer Portal settings once, and point a webhook at
`https://<deployment>.convex.site/stripe/webhook`. For local work, forward
events with `stripe listen --events <list> --forward-to
<NEXT_PUBLIC_CONVEX_SITE_URL>/stripe/webhook` and use the `whsec_` it prints.
BILLING.md has the full event list. Stripe Tax is off. The full setup, the event list
and how to turn tax on are in [`convex/BILLING.md`](convex/BILLING.md).

---

## Agent tools (WebMCP)

Signed-in pages under `/protected` register agent tools with the browser's
WebMCP API (`document.modelContext`), so an agent in the browser can list,
create, complete and delete the user's todos. A user gets the tools only with
the `agent.access` capability, which the default `member` role has. The tools
call the same Convex functions as the UI, with the user's session. See
[`lib/agent-tools/README.md`](lib/agent-tools/README.md).

WebMCP is a draft. Chrome ships it behind a flag for local work and as an
origin trial (Chrome 149 to 156) for deployed sites.

### Local development

1. Use Chrome 149 or later.
2. Open `chrome://flags/#enable-webmcp-testing`, set it to **Enabled**, and
   relaunch Chrome.
3. Install the
   [Model Context Tool Inspector](https://chromewebstore.google.com/detail/model-context-tool-inspec/gbpdfapgefenggkahomfgkhfehlcenpd)
   extension.
4. Run `npm run dev:all`, sign in, and open `/protected`.
5. Open the inspector from the toolbar. It should list `list_todo_lists`,
   `create_todo`, `complete_todo` and `delete_todo`. Run `delete_todo` with an
   item ID from `list_todo_lists`. The page asks you to allow it before
   anything is deleted.

localhost needs no token. In browsers without WebMCP, the
`@mcp-b/webmcp-polyfill` package installs `document.modelContext` so browser
extensions such as the MCP-B bridge can still find the tools.

### Origin trial token (deployed sites)

Visitors' browsers only expose WebMCP on your site if it is enrolled in the
trial.

1. Register your production origin for the
   [WebMCP origin trial](https://developer.chrome.com/origintrials/#/register_trial/4163014905550602241).
   A token works only for the origin it was issued for. Preview deployments
   and other domains need their own.
2. Set `WEBMCP_ORIGIN_TRIAL_TOKEN` to the token as a Coolify runtime
   **Environment Variable**. It is read per request, so a restart picks it up
   without a rebuild.
3. `components/webmcp-origin-trial.tsx` renders it as
   `<meta http-equiv="origin-trial">` on `/protected` pages. Check for the tag
   in the page source.

The trial ends with Chrome 156. Remove the variable when it does.

---

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| `getUserIdentity()` returns null / users can't read their data | `convex` JWT template missing, or `CLERK_JWT_ISSUER_DOMAIN` unset/wrong **on that specific deployment** (dev vs prod are separate) |
| Browser can't connect to Convex in prod, works locally | `NEXT_PUBLIC_CONVEX_URL` set as a *runtime* var in Coolify instead of a **Build Variable** — it wasn't baked in. Set it as a build variable and **rebuild** |
| Auth works in dev, breaks in prod | Prod is using the dev Clerk issuer (or vice-versa) — issuer domain must match the instance whose keys the app ships with |
| Webhook deliveries fail (400) | `CLERK_WEBHOOK_SECRET` on the Convex deployment doesn't match the endpoint's signing secret |
| `convex deploy` hits the wrong deployment | `CONVEX_DEPLOY_KEY` points at a different project/deployment |
| Docker build fails: "NEXT_PUBLIC_… is not set" | The Build Variable isn't configured in Coolify |

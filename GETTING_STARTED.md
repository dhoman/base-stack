# Getting Started (Clerk + Convex, reactive)

The app talks to Convex **directly from the browser** via reactive subscriptions
(`useQuery`/`useMutation`). Data changes push to every connected client
automatically — no REST layer, no manual refetching. Clerk issues the JWT that
authenticates the browser to Convex.

## 1. Install dependencies

```bash
npm install
```

## 2. Set env vars

Create `.env.local`:

```bash
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
CONVEX_DEPLOYMENT=dev:your-deployment
NEXT_PUBLIC_CONVEX_URL=https://your-deployment.convex.cloud
```

Local dev needs only development values. Both Clerk keys come from your Clerk
**development** instance (`pk_test_…` and `sk_test_…` under API Keys), and
`npx convex dev` writes the two Convex values. Production keys are never
needed locally.

If the Clerk publishable key or Convex URL is missing, `npm run dev` still
starts. The sign-in and sign-up pages show setup instructions when the Clerk
publishable key is missing. `/protected` also checks for a missing Convex URL.

## 3. One-time Clerk ⇆ Convex auth setup

Reactive auth needs Clerk and Convex to trust each other. Do this once:

1. **Clerk JWT template** — Clerk Dashboard → **JWT Templates** → **New
   template** → **Convex**. Save. Copy the **Issuer** URL (e.g.
   `https://your-subdomain.clerk.accounts.dev`).
2. **Tell Convex the issuer** (used by `convex/auth.config.ts`):
   ```bash
   npx convex env set CLERK_JWT_ISSUER_DOMAIN https://your-subdomain.clerk.accounts.dev
   ```

### (Optional) Sync Clerk users into the `profiles` table via webhook

3. Clerk Dashboard → **Webhooks** → **Add Endpoint**:
   - URL: `https://your-deployment.convex.site/clerk-webhook` (note `.site`)
   - Events: `user.created`, `user.updated`, `user.deleted`
4. Copy the **Signing Secret** (`whsec_…`) and set it on Convex:
   ```bash
   npx convex env set CLERK_WEBHOOK_SECRET whsec_xxx
   ```

## 4. Run everything with one command

```bash
npm run dev:all
```

This runs Next.js (`http://localhost:3000`) and the Convex dev watcher together.
The Convex watcher hot-pushes `convex/` functions and regenerates
`convex/_generated/` on save.

> First run only: run `npx convex dev` once on its own to complete the browser
> login / deployment link, then use `npm run dev:all` thereafter.

Prefer separate terminals? `npm run dev` and `npm run setup:convex` still work.

## 5. Open the app

- Home: `http://localhost:3000`
- Todo app: `http://localhost:3000/protected`

To see reactivity: open `/protected` in two tabs and add a task in one — it
appears in the other instantly.

# Deployment Guide (Clerk + Convex)

> **This is the Docker mechanics reference.** For the full production procedure —
> Clerk production instance, Convex prod deployment, `convex deploy`, and how to
> configure everything in **Coolify** — follow **[SETUP.md → Part B](./SETUP.md)**.

## Environment variables

The app reaches Convex from the browser (reactive), so it needs very few vars:

**Build-time** (baked into the client bundle — must be present at `next build`):
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_CONVEX_URL`
- `NEXT_PUBLIC_APP_URL` (the deployed origin, for example `https://your-app.com`)

**Runtime** (server-only):
- `CLERK_SECRET_KEY`

Auth-provider and webhook secrets (`CLERK_JWT_ISSUER_DOMAIN`,
`CLERK_WEBHOOK_SECRET`) live on the **Convex deployment**, set via
`npx convex env set --prod …`, not on the app container. `CONVEX_URL` is no longer
used by app code (the server-side Convex client was removed).

> **Coolify note:** set the build-time vars as **Build Variables** and the runtime
> var as an **Environment Variable** in the Coolify UI. A committed
> `.env.production` file is **not** read by Coolify — and `NEXT_PUBLIC_*` set only
> at runtime will not reach the browser (rebuild required to change them).

## Docker Compose (self-hosted, non-Coolify)

```bash
cp .env.example .env.production
# set the build-time + runtime values in .env.production

docker-compose -f docker-compose.prod.yml up --build -d
```

## Docker Build Script

Local:

```bash
./docker-build.sh
```

Production:

```bash
./docker-build.sh production
```

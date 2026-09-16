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

## Continuous deployment

Every push to `main` (including merged pull requests) runs the
`Deploy Backend` workflow in `.github/workflows/deploy.yml`. It performs the
same steps as `npm run deploy:backend:prod`, in order:

1. `verify` — lint, typecheck, and unit tests (the same gate as
   `npm run verify`, minus `next build`, which Coolify performs for the web app).
2. `deploy-convex` — `npx convex deploy`, then run pending data migrations.

The Next.js app itself is built and deployed separately by Coolify. Deploys are
serialized; a newer push waits for the running deploy to finish. The workflow
can also be started by hand from the Actions tab.

Configure this repository secret (Settings → Secrets and variables →
Actions) before relying on it:

| Secret | Value |
| --- | --- |
| `CONVEX_DEPLOY_KEY` | Production deploy key from the Convex dashboard (Project → Settings → Deploy Keys) |

The workflow checks that `CONVEX_DEPLOY_KEY` is set before deploying and fails
early with a clear message if it is missing. The manual commands remain valid
for first-time setup and for deploying from a workstation.

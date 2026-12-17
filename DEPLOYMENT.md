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

## Docker Compose (local test of a production build)

`docker-compose.prod.yml` exists to run a production build locally with real
values. Coolify does not use it: every app from this template deploys with the
Dockerfile build pack (see [SETUP.md → B5](./SETUP.md)).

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

1. `verify` — lint, typecheck, unit tests, then the app's optional
   `verify:extra` script (the same gate as `npm run verify`, minus `next build`,
   which Coolify performs for the web app).
2. `deploy-convex` — `npx convex deploy`, then the app's optional
   `convex:post-deploy` script, then pending data migrations.
3. `deploy-trigger` — **opt-in.** Deploys Trigger.dev tasks. Skipped unless the
   `TRIGGER_API_URL` repository variable is set (see below).

The Next.js app itself is built and deployed separately by Coolify. Deploys are
serialized; a newer push waits for the running deploy to finish. The workflow
can also be started by hand from the Actions tab.

### The workflow file is template-owned

`deploy.yml` is synced from the base-stack template with the `replace`
strategy: every template sync overwrites it. **Do not hand-edit it in an app.**
Customize it through the hooks below instead, so the file stays identical across
apps and template improvements keep flowing. An app that genuinely needs a
different workflow should add `workflow-deploy` to its `excludeRules` in
base-stack's `downstream-repos.json`.

### Customization hooks

| Hook | Kind | Effect |
| --- | --- | --- |
| `verify:extra` | npm script | Runs at the end of the `verify` job and of `npm run verify`. Use it for checks the template does not run itself, such as Python unit tests. A failure blocks the deploy. |
| `.python-version` | file | Installs that Python version (via `actions/setup-python`) in the `verify` job before `verify:extra`. The script installs its own dependencies. |
| `convex:post-deploy` | npm script | Runs after `convex deploy` and before migrations, in CI and in `deploy:backend:prod`. Use it for idempotent seeding of reference data that migrations depend on. |
| `deploy:trigger:prod` | npm script | Local-only counterpart to the CI Trigger job, run by `deploy:backend:prod` when defined (for example `npx trigger.dev deploy --env prod --profile my-server`). CI does not use it. |
| `TRIGGER_API_URL` | repository variable | Enables the `deploy-trigger` job. The Trigger.dev webapp URL: your self-hosted URL, or `https://api.trigger.dev` for cloud. |
| `TRIGGER_REGISTRY` | repository variable | Self-hosted Trigger.dev only: the image registry the server pulls task images from. When set, CI logs in to it before deploying. |

Repository variables live under Settings → Secrets and variables → Actions →
Variables. The scripts are optional; the workflow and `deploy:backend:prod`
skip them when they are not defined.

### Secrets

Configure these repository secrets (Settings → Secrets and variables →
Actions → Secrets) before relying on the workflow. It checks the ones it needs
and fails early with a clear message if any is missing.

| Secret | Needed when | Value |
| --- | --- | --- |
| `CONVEX_DEPLOY_KEY` | always | Production deploy key from the Convex dashboard (Project → Settings → Deploy Keys), with the permissions listed below |
| `TRIGGER_ACCESS_TOKEN` | `TRIGGER_API_URL` is set | Personal access token (`tr_pat_...`) from the Trigger.dev dashboard (Account → Personal Access Tokens). Replaces a local CLI login profile. |
| `TRIGGER_REGISTRY_USERNAME` | `TRIGGER_REGISTRY` is set | Username for that registry |
| `TRIGGER_REGISTRY_PASSWORD` | `TRIGGER_REGISTRY` is set | Password or token for that registry |

### Convex deploy key permissions

When you create the key in the dashboard you choose which actions it may
perform. Grant the ones the `deploy-convex` job uses:

| Permission | Needed when | Used by |
| --- | --- | --- |
| `deployment:deploy` | always | `npx convex deploy` |
| `deployment:data:view` | always | `npx convex deploy`, which fails with this action named when the key lacks it |
| `deployment:functions:runInternalMutations` | always | `migrations:runMigrations`, and any internal mutation the app's `convex:post-deploy` script runs |
| `deployment:env:view` | `convex:post-deploy` runs `npx convex env set` | `npx convex env set` (Stonks' deploy failed on this action before it was added) |
| `deployment:env:write` | `convex:post-deploy` runs `npx convex env set` | Setting environment variables, such as a deployed-commit stamp |
| `deployment:functions:runInternalActions` | `convex:post-deploy` runs an internal action | `npx convex run` on that action |

Optional: `deployment:functions:runInternalQueries` lets the same key run
`npm run convex:migrations:list`, and `deployment:logs:view` helps with
debugging. The workflow does not need data write, pause and unpause,
acting as a user, or usage limits. The full list of actions is on Convex's
[role actions](https://docs.convex.dev/team-management/role-actions) page.

A missing permission fails the step with an error naming the action. When an
app adds a new `convex` CLI call to its hooks, add the matching permission to
the key.

### Trigger.dev CLI version

The CI job runs `npx trigger.dev deploy`, which resolves the CLI from the app's
`devDependencies`. Pin `trigger.dev` there at the version that matches your
`@trigger.dev/sdk` and, for self-hosted, your server. Without a pin `npx`
fetches the latest release.

The manual commands remain valid for first-time setup and for deploying from a
workstation.

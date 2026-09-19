# Base Stack (Next.js + Clerk + Convex)

Template repo for bootstrapping new apps with:

- Next.js App Router
- Clerk authentication
- Convex backend/data layer
- Tailwind + shadcn/ui
- Docker/Coolify-friendly deployment

> **📖 Full setup — [SETUP.md](./SETUP.md)** is the canonical guide covering every
> Clerk + Convex step for both development and Coolify production. The quick start
> below gets you running locally.

## Local setup

1. Install dependencies:

```bash
npm install
```

2. Configure environment variables in `.env.local`:

```bash
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
CONVEX_DEPLOYMENT=dev:your-deployment
NEXT_PUBLIC_CONVEX_URL=https://your-deployment.convex.cloud
```

3. Complete the one-time Clerk ⇆ Convex auth setup (JWT template + issuer domain,
   and optionally the user-sync webhook). See [GETTING_STARTED.md](./GETTING_STARTED.md).

4. Start Next.js **and** the Convex dev watcher together:

```bash
npm run dev:all
```

The browser subscribes to Convex directly (reactive `useQuery`/`useMutation`), so
data changes push live to every connected client. Prefer separate terminals? Run
`npm run dev` and `npm run setup:convex` (or `npm run convex:local` for a local
deployment) instead.

## Convex commands

```bash
# Cloud dev deployment watcher
npm run setup:convex

# Local deployment watcher
npm run convex:local

# Show current deployment selection from .env.local
npm run convex:deployment:current

# List migration status on current deployment
npm run convex:migrations:list

# List migration status on an explicit deployment
npm run convex:migrations:list:deployment --deployment=dev:your-deployment-name

# Run data migrations on current deployment
npm run convex:migrate

# Run data migrations on an explicit deployment
npm run convex:migrate:deployment --deployment=dev:your-deployment-name

# Run data migrations on prod deployment
npm run convex:migrate:prod
```

You can also pass Convex CLI flags straight through to the default commands:

```bash
npm run convex:migrations:list -- --deployment-name=dev:your-deployment-name
npm run convex:migrate -- --deployment-name=dev:your-deployment-name
```

## Convex migrations

- Schema and index changes live in `convex/schema.ts` and are pushed by Convex CLI.
- Data migrations live in `convex/migrations.ts` and run through the
  [`@convex-dev/migrations`](https://www.convex.dev/components/migrations) component.
- To add one: export it with `migrations.define({ table, migrateOne })`, then append
  that export to the `migrations.runner([...])` list at the bottom of the file.
  `migrateOne` runs once per document — return an object to apply it as a patch, or
  nothing to leave the document alone.
- The component tracks completion in its own tables and pages through each table with
  a resumable cursor across transactions, so `npm run convex:migrate` is safe to
  re-run and finished migrations are skipped.
- Rehearse first with `npx convex run migrations:yourMigration '{"dryRun": true}'`,
  which commits nothing and records no state.
- `app_migrations` is a deprecated leftover from the previous hand-rolled runner. It
  stays in the schema only because Convex will not accept a schema omitting a table
  that still holds rows; drop it once those rows are deleted.

## Shared agent instructions

Edit `.agent-policy/common.md` for shared workflow or `.agent-policy/base-stack.md`
for stack conventions, then run `npm run agents:sync` and `npm run agents:check`.
Each app keeps its own instructions outside the managed sections of `AGENTS.md`
and `CLAUDE.md`. The seven imported workflow skills stay unchanged and pinned to
their upstream commit.

See the [agent policy guide](./.agent-policy/README.md) for downstream profiles,
migration previews, updating skills, and keeping repository and global unslop
separate.

## Production

Use [DEPLOYMENT.md](./DEPLOYMENT.md) for Docker/Coolify deployment steps.

Merging to `main` runs the production backend steps automatically through the
`Deploy Backend` GitHub Actions workflow (`.github/workflows/deploy.yml`):
verify (lint, typecheck, tests), deploy Convex and run migrations, and
optionally deploy Trigger.dev tasks. The Next.js app is built and deployed
separately by Coolify. The workflow file is template-owned; apps customize it
through npm hook scripts and repository variables, documented under
"Continuous deployment" in [Deployment](./DEPLOYMENT.md).

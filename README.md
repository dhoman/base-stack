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
CLERK_DOMAIN=your-subdomain.clerk.accounts.dev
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
- Data migrations live in `convex/migrations.ts`.
- Convex tracks executed data migrations in the `app_migrations` table.
- Add each new migration as a new entry in the `migrations` array, keep names unique, then run `npm run convex:migrate`.

## Production

Use [DEPLOYMENT.md](./DEPLOYMENT.md) for Docker/Coolify deployment steps.


# Base Stack (Next.js + Clerk + Convex)

Template repo for bootstrapping new apps with:

- Next.js App Router
- Clerk authentication
- Convex backend/data layer
- Tailwind + shadcn/ui
- Docker/Coolify-friendly deployment

## Local setup

1. Install dependencies:

```bash
npm install
```

2. Configure environment variables in `.env.local`:

```bash
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
NEXT_PUBLIC_CONVEX_URL=
CONVEX_URL=
```

3. Start the app:

```bash
npm run dev
```

4. Start Convex cloud dev backend/codegen:

```bash
npm run setup:convex
```

Or run Convex against a local deployment:

```bash
npm run convex:local
```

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

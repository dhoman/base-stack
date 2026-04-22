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

4. Start Convex dev backend/codegen:

```bash
npm run setup:convex
```

## Production

Use [DEPLOYMENT.md](./DEPLOYMENT.md) for Docker/Coolify deployment steps.


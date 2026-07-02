# Getting Started (Clerk + Convex)

## 1. Install dependencies

```bash
npm install
```

## 2. Set env vars

Create `.env.local`:

```bash
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
NEXT_PUBLIC_CONVEX_URL=
CONVEX_URL=
```

## 3. Start Next.js

```bash
npm run dev
```

## 4. Start Convex

In a second terminal:

```bash
npm run setup:convex
```

Use this instead if you want a local Convex deployment:

```bash
npm run convex:local
```

## 5. Open app

- Home: `http://localhost:3000`
- Todo app: `http://localhost:3000/protected`

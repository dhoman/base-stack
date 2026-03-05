# Deployment Guide (Clerk + Convex)

## Required Environment Variables

- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
- `CLERK_SECRET_KEY`
- `NEXT_PUBLIC_CONVEX_URL`
- `CONVEX_URL`

Use the same Convex deployment URL for `NEXT_PUBLIC_CONVEX_URL` and `CONVEX_URL` unless you intentionally separate public/server routing.

## Docker Compose

```bash
cp .env.example .env.production
# set Clerk + Convex values in .env.production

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

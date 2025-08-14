# Deployment Guide

This project now uses a battle-tested Docker deployment approach based on the official Next.js Docker examples.

## Key Changes

1. **Separated Concerns**: Migrations are handled separately from the application build
2. **Official Docker Pattern**: Uses Vercel's recommended multi-stage Dockerfile
3. **External Migrations**: Database migrations run as a separate service/container
4. **Clean Build Process**: No build-time secrets or external dependencies

## Deployment Options

### Option 1: Docker Compose (Recommended)

1. **Set up environment variables**:
```bash
cp .env.example .env.production
# Edit .env.production with your production values
```

2. **Run migrations**:
```bash
docker-compose -f docker-compose.prod.yml --profile migration up migrate
```

3. **Start the application**:
```bash
docker-compose -f docker-compose.prod.yml up web -d
```

### Option 2: Separate Commands

1. **Build and run migrations**:
```bash
docker build -f Dockerfile.migrate -t app-migrate .
docker run --env-file .env.production app-migrate
```

2. **Build and run the main application**:
```bash
docker build -t app-web .
docker run -d -p 3000:3000 --env-file .env.production app-web
```

### Option 3: Manual Migration Script

If you prefer to run migrations outside of Docker:

1. **Make the script executable**:
```bash
chmod +x scripts/migrate.sh
```

2. **Set environment variables and run**:
```bash
export SUPABASE_PROJECT_REF="your-project-ref"
export SUPABASE_DB_PASSWORD="your-db-password"
./scripts/migrate.sh
```

3. **Then build and run the app**:
```bash
docker build -t app-web .
docker run -d -p 3000:3000 --env-file .env.production app-web
```

## Environment Variables

### Required for Migrations:
- `SUPABASE_PROJECT_REF`: Your Supabase project reference ID
- `SUPABASE_DB_PASSWORD`: Your Supabase database password  
- `SUPABASE_ACCESS_TOKEN`: Your Supabase access token (get from: supabase login)

### Required for Application Runtime:
- `NEXT_PUBLIC_SUPABASE_URL`: Your Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Your Supabase anonymous key
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`: Your Clerk publishable key (if using Clerk)

## Benefits of This Approach

1. **Reliability**: Uses battle-tested patterns from the Next.js team
2. **Security**: No build-time secrets or sensitive data in Docker layers
3. **Separation of Concerns**: Migrations and app deployment are independent
4. **Flexibility**: Works with any Docker-compatible platform (Coolify, Railway, etc.)
5. **Debugging**: Easier to troubleshoot migration vs application issues
6. **CI/CD Friendly**: Can run migrations in CI pipeline before deploying

## CI/CD Integration

For automated deployments, run migrations in your CI/CD pipeline:

```yaml
# Example GitHub Actions step
- name: Run Supabase Migrations
  run: |
    docker build -f Dockerfile.migrate -t migrate .
    docker run --rm \
      -e SUPABASE_PROJECT_REF=${{ secrets.SUPABASE_PROJECT_REF }} \
      -e SUPABASE_DB_PASSWORD=${{ secrets.SUPABASE_DB_PASSWORD }} \
      migrate
```

## Build app for Local and Production

  Local build (default):
  ./docker-build.sh
  # or explicitly
  ./docker-build.sh local

  Production build:
  ./docker-build.sh prod
  # or
  ./docker-build.sh production
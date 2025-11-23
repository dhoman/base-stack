# Base Stack

## Purpose

This repository is a base stack for building commercial applications. It includes authentication, database, UI components, and a complete todo list application as an example.

## Features

- **Next.js 15** - React framework with App Router
- **Supabase** - Database and authentication backend
- **Clerk** - User authentication and management  
- **Tailwind CSS** - Utility-first CSS framework
- **shadcn/ui** - High-quality UI components
- **TypeScript** - Type-safe development
- **Todo App** - Complete example with CRUD operations and reordering

## Application Structure

- **`/` (Home)** - Marketing landing page with features and CTA
- **`/protected`** - Todo list application (requires authentication)
- **`/auth/*`** - Authentication pages (login, signup, etc.)

## Quick Start

### 1. Local Environment Setup

After cloning the repo:

```bash
cd base-stack
npm install
cp .env.example .env
cp .env.example .env.local

# Update Supabase project_id to match your directory name
npm run setup:project-id
```

**Important:** The Supabase `project_id` should match your working directory name to avoid conflicts when running multiple projects. The script above automatically updates `supabase/config.toml` with your current directory name.

**Note:** When cloning this repo for different projects, always run `npm run setup:project-id` after renaming your directory to ensure proper project isolation.

### 2. Environment Variables

The application requires two environment files:
- `.env` - For production/remote Supabase and Clerk keys
- `.env.local` - For local development overrides

**Production/Remote Configuration (`.env`):**
```bash
# Supabase (for remote/production)
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

# Clerk Authentication
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key
CLERK_SECRET_KEY=your_clerk_secret_key
```

**Local Development Configuration (`.env.local`):**
```bash
# Local Supabase (overrides .env values for local development)
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_local_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_local_service_role_key
```

**Getting Local Supabase Keys:**
After running `supabase start`, get your local keys with:
```bash
supabase status
```
Copy the values from the output:
- API URL → `NEXT_PUBLIC_SUPABASE_URL`
- anon key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`  
- service_role key → `SUPABASE_SERVICE_ROLE_KEY`

**Environment Switching:**
- **Local Development**: Use `.env.local` with local Supabase URLs
- **Production/Remote**: Remove `.env.local` to use `.env` values

### 3. Development Commands

```bash
# Start development server with Turbopack
npm run dev

# Build for production
npm run build

# Start production server
npm run start

# Run linting
npm run lint
```

## Local Supabase Development

### Initial Setup

```bash
# Initialize Supabase (if not already done)
supabase init

# Start local Supabase stack
supabase start

# Check status and get local keys
supabase status
```


### Database Migrations

**⚠️ For Local Development (Destructive):**
```bash
# Resets entire database and applies all migrations
# WARNING: This deletes ALL data in your local database
supabase db reset
```

**✅ For Production/Preserving Data:**
```bash
# Applies new migrations without deleting existing data
supabase db push
```

**Migration Files:**
- `supabase/migrations/20250125000001_create_todo_schema.sql` - Main todo app schema
- `supabase/migrations/20250125000002_create_rls_policies.sql` - Row Level Security policies  
- `supabase/migrations/20250125000003_add_sort_order_to_todo_items.sql` - Item reordering

### Database Schema

The application includes:
- **`profiles`** - Core user data linked to Clerk (keep this!)
- **`demo_todo_lists`** - Demo todo lists (can be deleted)
- **`demo_todo_items`** - Demo tasks with completion and ordering (can be deleted)
- **`demo_todo_list_shares`** - Demo sharing functionality (can be deleted)

## Clerk Authentication Setup

### 1. Clerk Dashboard Configuration

In your Clerk dashboard, configure these URLs:

**Component Paths:**
- Sign-in page: `/auth/login`
- Sign-up page: `/auth/sign-up`  
- After sign-in URL: `/protected`
- After sign-up URL: `/protected`

### 2. OAuth Setup

For Google OAuth (or other providers):
1. Enable the provider in Clerk dashboard
2. Configure redirect URLs to point to your domain
3. Test authentication flow

## Application Features

### Todo List Application

- **Multiple Lists**: Create and manage separate todo lists
- **Task Management**: Add, complete, and delete individual tasks
- **Reordering**: Use up/down arrows to prioritize tasks
- **Real-time Updates**: Changes persist immediately
- **User Isolation**: Each user sees only their own data

### Security Features

- **Row Level Security (RLS)**: Database-level access control
- **Server-side Authentication**: API routes validate user access
- **Ownership Verification**: Users can only access their own data

## Development Tips


### Data Persistence

- **`supabase db reset`**: Use for schema changes during development (deletes data)
- **`supabase db push`**: Use for production migrations (preserves data)

### Debugging

- Check browser console for client-side errors
- Check terminal for server-side API errors
- Use Supabase Studio (local: http://127.0.0.1:54323) to inspect database

## Deployment

### Vercel (Recommended)

1. Connect your GitHub repository to Vercel
2. Add environment variables in Vercel dashboard
3. Deploy automatically on git push

### Other Hosting

The app works on any Node.js hosting platform. Ensure environment variables are configured properly.

## Removing the Demo Todo App (Optional)

The Base Stack includes a complete todo application as a working example. **It's perfectly fine to leave it in place** - it won't interfere with your own application development.

When you're ready to remove the demo and start fresh, here's how to do it safely:

### Quick Removal Steps

```bash
# 1. Remove API routes
rm -rf app/api/todos

# 2. Remove service files
rm lib/todo-service.ts lib/todo-service-server.ts

# 3. Remove components
rm components/todo-app.tsx

# 4. Update protected page
# Replace TodoApp component with your own content in app/protected/page.tsx

# 5. Clean up database (choose one option):

# Option A: Remove demo tables only (keeps migration files for reference)
# Run this SQL in your database:
# DROP TABLE IF EXISTS demo_todo_list_shares CASCADE;
# DROP TABLE IF EXISTS demo_todo_items CASCADE; 
# DROP TABLE IF EXISTS demo_todo_lists CASCADE;

# Option B: Remove everything and start fresh
rm supabase/migrations/20250125000001_create_todo_schema.sql
rm supabase/migrations/20250125000002_create_rls_policies.sql  
rm supabase/migrations/20250125000003_add_sort_order_to_todo_items.sql
supabase db reset
```

**Note:** The `profiles` table should always be kept - it's core infrastructure for linking Clerk users to your database.

The demo uses `demo_*` prefixed table names to make it obvious what's example code vs. core infrastructure.

## Links and Resources

- [Supabase Local Development](https://supabase.com/docs/guides/local-development/cli/getting-started)
- [Clerk Documentation](https://clerk.com/docs)
- [Next.js App Router](https://nextjs.org/docs/app)
- [shadcn/ui Components](https://ui.shadcn.com)

## Hosting / DNS on Coolify

[https://coolify.khronos.io/](https://coolify.khronos.io/)

go to Projects then Resources
+ New
Private Repository (with GitHub App)
select khronos-coolify
select the repository from dropdown of github repos under my account
select Dockerfile as buildpack
set domain to whatever subdomain you want (TODO: add steps on how to add custom domains to the app, and to coolify)


## Clerk
https://dashboard.clerk.com/
create new application (from dropdown (middle one))
when ready create production environment (some of these steps are same for prod and dev
)
settings under developers -> domains (might require you to create dns records)
the first value (ie "clerk" ) are the host value, the latter value is the data value 

do the steps outlined below for facebook
https://clerk.com/docs/authentication/social-connections/facebook

do the steps outlined below for google
https://clerk.com/docs/authentication/social-connections/google

## Supabase Prod
⏺ Perfect! Now add these environment variables to your main app (not the Supabase service) in Coolify:

  In your main app's environment variables in Coolify, add:
  - POSTGRES_PASSWORD = (copy the value from your Supabase service's SERVICE_PASSWORD_POSTGRES)
  - POSTGRES_HOST = (copy the value from your Supabase service's POSTGRES_HOSTNAME)
  - POSTGRES_DB = (copy the value from your Supabase service's POSTGRES_DB)

https://coolify.io/docs/services/supabase
 known bug on the supabase image, have to modify the supabase db thing under the supabase application in coolify and set it to the public then manually edit the docker compose

 > ok, figured out the supadb issue. this site had the rundown. there is a known
  bug with the supabase image that coolify provides
  https://coolify.io/docs/services/supabase my question is... when I eventually
  scale up to 2 applications / 2 instances of supabase running on coolify, how
  would I have to change the port mappings?

⏺ For scaling to multiple Supabase instances, you'll need to handle port
  conflicts since each service needs unique external ports:

  Port Mapping Strategy:

  First Supabase instance (existing):
  - Keep current ports: 8000:8000, 5432:5432, etc.

  Second Supabase instance:
  - Use different external ports: 8001:8000, 5433:5432, etc.
  - Internal ports stay the same (right side of mapping)

  Example Setup:

  App 1 + Supabase 1:
  Supabase ports: 8000:8000, 5432:5432
  App env: POSTGRES_HOST=supabase-app1, POSTGRES_PORT=5432

  App 2 + Supabase 2:
  Supabase ports: 8001:8000, 5433:5432
  App env: POSTGRES_HOST=supabase-app2, POSTGRES_PORT=5432

  Key Points:

  - External ports must be unique across your server
  - Internal ports stay the same (what the container expects)
  - Service names should be unique (supabase-app1, supabase-app2)
  - Each app connects to its own Supabase using the service name

  This way each app has its own isolated Supabase instance with no port
  conflicts.

Developers - API Key


## Stripe



## TODO for me next steps

⏺ 4. Now you need to set up a managed Supabase project and update your
  environment variables:

  In Coolify, remove these environment variables from your app:
  - POSTGRES_PASSWORD
  - POSTGRES_HOST
  - POSTGRES_DB

  Create a new Supabase project at https://supabase.com and get:
  - NEXT_PUBLIC_SUPABASE_URL - From your project settings
  - NEXT_PUBLIC_SUPABASE_ANON_KEY - From your project API settings

  Add these to your Coolify app environment variables:
  - NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
  - NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

  5. Apply your migrations to the managed Supabase:

  Run this locally to apply migrations to your new Supabase project:

  # Link to your managed Supabase project
  supabase link --project-ref YOUR_PROJECT_REF

  # Push migrations
  supabase db push

    In your managed Supabase project:
  1. Go to Settings → API → Generate access token
  2. Note your project ref (from URL: https://[PROJECT_REF].supabase.co)
  3. Get your database password

  In Coolify environment variables:
  - SUPABASE_PROJECT_REF = your project reference
  - SUPABASE_ACCESS_TOKEN = your access token
  - SUPABASE_DB_PASSWORD = your database password

  This gives you the safety you want: migrations must succeed for deployment to
  proceed, and failed deployments won't affect your running app.


  ## Updates to this template and pull them into another repo


Add as remote and merge (recommended)

  cd /path/to/new-repo
  git remote add template /Users/dhoman/Source/base-stack
  git fetch template
  git merge template/main --allow-unrelated-histories
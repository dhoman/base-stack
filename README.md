
# Base Stack

<p align="center">
  Derek's dumbass idea to reinvent the wheel
</p>
<p align="center">
  based off of 
  <a href="https://github.com/vercel/next.js/tree/canary/examples/with-supabase">create-next-app --example with-supabase</a>
</p>

<p align="center">
  <a href="#features"><strong>Features</strong></a> ·
  <a href="#demo"><strong>Demo</strong></a> ·
  <a href="#deploy-to-vercel"><strong>Deploy to Vercel</strong></a> ·
  <a href="#clone-and-run-locally"><strong>Clone and run locally</strong></a> ·
  <a href="#feedback-and-issues"><strong>Feedback and issues</strong></a>
  <a href="#more-supabase-examples"><strong>More Examples</strong></a>
</p>
<br/>

## Features

- Works across the entire [Next.js](https://nextjs.org) stack
  - App Router
  - Pages Router
  - Middleware
  - Client
  - Server
  - It just works!
- supabase-ssr. A package to configure Supabase Auth to use cookies
- Password-based authentication block installed via the [Supabase UI Library](https://supabase.com/ui/docs/nextjs/password-based-auth)
- Styling with [Tailwind CSS](https://tailwindcss.com)
- Components with [shadcn/ui](https://ui.shadcn.com/)

## Demo

You can view a fully working demo at [demo-nextjs-with-supabase.vercel.app](https://demo-nextjs-with-supabase.vercel.app/).


## Clone and run locally

1. Clone this repo or use it as a template:

   ```bash
   git clone https://github.com/your-username/base-stack.git my-app
   cd my-app
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. **Configure Supabase** - Choose either local development OR cloud:

   ### Option A: Local Supabase Development (Recommended for new projects)

   Run the setup script to configure unique ports for your project (avoids conflicts with other local Supabase instances):

   ```bash
   node scripts/setup-supabase.js
   ```

   This script automatically:
   - Sets a unique `project_id` based on your directory name
   - Assigns a deterministic port range to avoid conflicts

   **Available options:**

   ```bash
   # Custom port base (54000-65000 range)
   node scripts/setup-supabase.js --port-base 55000

   # Generate new JWT secret
   node scripts/setup-supabase.js --new-jwt

   # Override project ID
   node scripts/setup-supabase.js --project-id myapp

   # Combine options
   node scripts/setup-supabase.js --port-base 55000 --new-jwt
   ```

   Then start local Supabase:

   ```bash
   supabase start
   ```

   Copy the output values to `.env.local`:

   ```bash
   cp .env.example .env.local
   # Update with the API URL and anon key from `supabase start` output
   ```

   ### Option B: Cloud Supabase

   Create a project [via the Supabase dashboard](https://database.new), then:

   ```bash
   cp .env.example .env.local
   ```

   Update `.env.local` with your project credentials:

   ```
   NEXT_PUBLIC_SUPABASE_URL=[INSERT SUPABASE PROJECT URL]
   NEXT_PUBLIC_SUPABASE_ANON_KEY=[INSERT SUPABASE PROJECT API ANON KEY]
   ```

   Both values can be found in [your Supabase project's API settings](https://supabase.com/dashboard/project/_?showConnect=true)

4. Run the Next.js development server:

   ```bash
   npm run dev
   ```

   The starter kit should now be running on [localhost:3000](http://localhost:3000/).

5. This template comes with the default shadcn/ui style initialized. If you instead want other ui.shadcn styles, delete `components.json` and [re-install shadcn/ui](https://ui.shadcn.com/docs/installation/next)

> Check out [the docs for Local Development](https://supabase.com/docs/guides/getting-started/local-development) for more on running Supabase locally.

## Feedback and issues

Please file feedback and issues over on the [Supabase GitHub org](https://github.com/supabase/supabase/issues/new/choose).

## More Supabase examples

- [Next.js Subscription Payments Starter](https://github.com/vercel/nextjs-subscription-payments)
- [Cookie-based Auth and the Next.js 13 App Router (free course)](https://youtube.com/playlist?list=PL5S4mPUpp4OtMhpnp93EFSo42iQ40XjbF)
- [Supabase Auth and the Next.js App Router](https://github.com/supabase/supabase/tree/master/examples/auth/nextjs)

## Template Sync

This repository can automatically sync shared files (UI components, configs, scripts) to downstream projects. The sync system lives in `.template-sync/`.

### Files

| File | Purpose |
|------|---------|
| `downstream-repos.json` | List of repositories to sync to. Add your repos here with `enabled: true`. |
| `sync-manifest.json` | Defines what files/directories to sync and the sync strategy for each. |
| `scripts/sync-to-repo.sh` | Shell script that performs the actual file synchronization. |

### Sync Strategies

| Strategy | Behavior |
|----------|----------|
| `mirror` | Copy all files, overwriting destination (includes deletes) |
| `replace` | Replace a single file entirely |
| `merge` | Add new files and update existing, never delete downstream-only files |
| `merge-add-only` | Only add new files, never update or delete |
| `skip-if-modified` | Skip if destination file differs from source |
| `merge-env` | Add new env vars without removing existing ones |

### Configuration

1. **Add a downstream repo** - Edit `downstream-repos.json`:
   ```json
   {
     "name": "my-project",
     "owner": "your-username",
     "repo": "my-project",
     "enabled": true,
     "baseBranch": "main",
     "excludeRules": [],
     "syncRuleOverrides": {}
   }
   ```

2. **Exclude specific sync rules** - Add rule IDs to `excludeRules` array (e.g., `["dockerfile", "tailwind-config"]`)

3. **Override a strategy** - Use `syncRuleOverrides` to change how a rule syncs for a specific repo:
   ```json
   "syncRuleOverrides": {
     "middleware": { "strategy": "skip" }
   }
   ```

### How It Works

- **Automatic:** Pushes to `main` that modify synced paths trigger the workflow
- **Manual:** Run via GitHub Actions with optional `target_repo`, `dry_run`, and `force_sync` inputs
- **PRs:** Creates a pull request in each downstream repo for review

### Requirements

- A GitHub PAT stored as `TEMPLATE_SYNC_PAT` secret with repo access to downstream repositories

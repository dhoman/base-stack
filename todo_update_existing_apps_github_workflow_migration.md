# TODO: Migrate existing downstream apps' GitHub deploy workflow (Supabase → Convex)

When the reactive-Convex work merges into `main`, the template's deploy workflow
changes from Supabase to Convex. The template sync now **propagates this
automatically**: the `workflow-deploy` rule is `strategy: "replace"`, so the next
sync opens a PR in each downstream app swapping its `deploy.yml` for the Convex
version (see "How the sync propagates it"). The workflow file lands via PR, but
each app still needs its **secrets and Convex env** set up by hand — that's what
this checklist covers.

---

## What changed upstream

### 1. `.github/workflows/deploy.yml` — rewritten

**Before (Supabase):**
```yaml
name: Deploy and Migrate
on:
  push:
    branches: [main]
# Installs the Supabase CLI, then:
#   supabase link --project-ref $SUPABASE_PROJECT_REF
#   supabase db push --include-all
# Secrets used: SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_REF,
#               SUPABASE_DB_PASSWORD, CLERK_DOMAIN
```

**After (Convex):**
```yaml
name: Deploy Convex
on:
  push:
    branches: [main]
    paths:                      # only runs when the backend changes
      - 'convex/**'
      - 'package.json'
      - 'package-lock.json'
  workflow_dispatch:            # can also be triggered manually
# Steps:
#   npm ci
#   npx convex deploy -y                 # push schema + functions to prod
#   npm run convex:migrate:prod          # run data migrations
# Secret used: CONVEX_DEPLOY_KEY
```

**What it does / doesn't do:** deploys the **Convex backend only** (schema +
functions + data migrations). It does **not** deploy the Next.js app — Coolify
does that separately. This mirrors the old workflow's role (which only pushed the
Supabase DB schema, never the app).

### 2. `.github/workflows/template-sync.yml` — trigger path changed
Path filter `supabase/migrations/**` → `convex/**`. Template syncs now fire when
Convex code changes instead of Supabase migrations. (Source-repo only; not a
per-app action.)

### 3. `.template-sync/sync-manifest.json` — `workflow-deploy` rule
Changed from `strategy: "skip-if-modified"` to `strategy: "replace"`. The deploy
workflow now propagates to downstream apps automatically (via sync PR) instead of
being silently skipped — see below. `template-sync.yml` also gained
`.github/workflows/deploy.yml` in its trigger paths, so future edits to the
deploy workflow fire a sync on their own.

---

## What each downstream app needs

### Secrets (GitHub → repo → Settings → Secrets and variables → Actions)

| Remove | Add |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | **`CONVEX_DEPLOY_KEY`** |
| `SUPABASE_PROJECT_REF` | |
| `SUPABASE_DB_PASSWORD` | |
| `CLERK_DOMAIN` (if only used by this workflow) | |

> **`CONVEX_DEPLOY_KEY` is per-app.** It's a **Production deploy key** unique to
> each app's Convex project — get it from that app's Convex dashboard:
> **Project → Settings → Deploy Keys**. There is no shared value; set a distinct
> one in each repo's Actions secrets.

### The workflow file itself
Handled automatically by the sync (see below). You don't hand-edit the downstream
`deploy.yml` anymore — just review and merge the sync PR.

---

## How the sync propagates it (important)

The `workflow-deploy` sync rule is now `strategy: "replace"`: the template sync
**overwrites** the downstream `deploy.yml` with the template version and opens a
PR for it. Every existing app currently has the **old Supabase** `deploy.yml`, so
the next sync will replace it with the Convex workflow and raise a PR in each app.
Nothing is force-pushed and nothing auto-merges — a human reviews and merges each
PR.

**Caveat — `replace` clobbers local customization.** If an app hand-edited its
`deploy.yml` (beyond the Supabase→Convex change), `replace` overwrites the whole
file; the diff shows up in the sync PR, so the reviewer can catch it and decline
or re-apply the customization. Secrets are **not** in the file (they live in
Actions secrets), so replacing the file does not touch them.

### Triggering the sync
- **Automatic:** merging a change to `.github/workflows/deploy.yml` (or the
  manifest) into `main` fires the sync via the `template-sync.yml` path filter.
- **Manual:** run the **Template Sync to Downstream Repos** workflow via
  `workflow_dispatch` (optionally scope to one `target_repo`, or use `dry_run` to
  preview without opening PRs).

### If an app should keep its own `deploy.yml`
Add the `workflow-deploy` rule ID to that app's `excludeRules` in
`downstream-repos.json` so the sync leaves its workflow alone.

---

## Validate on first CI run

The new workflow hasn't executed in CI yet. On the first run of a migrated app,
watch the **"Run data migrations (production)"** step:
`npm run convex:migrate:prod` = `npx convex run --prod migrations:runMigrations`.
When `CONVEX_DEPLOY_KEY` already targets prod, the `--prod` flag can be redundant
or error. If it fails, drop `--prod` from the `convex:migrate:prod` script (the
deploy key already selects the prod deployment). Apps with no data migrations:
this step is a harmless no-op.

---

## Per-app checklist

- [ ] Create a Production deploy key in the app's Convex project
- [ ] Add `CONVEX_DEPLOY_KEY` to the repo's Actions secrets
- [ ] Remove stale Supabase secrets (`SUPABASE_*`, and `CLERK_DOMAIN` if unused)
- [ ] Merge the template-sync PR that replaces `.github/workflows/deploy.yml`
      (opens automatically; or run the sync manually via `workflow_dispatch`)
- [ ] Confirm Convex prod deployment has `CLERK_JWT_ISSUER_DOMAIN` (and
      `CLERK_WEBHOOK_SECRET` if the app uses the webhook) set via
      `npx convex env set --prod …`
- [ ] Trigger the workflow (push to `convex/**` or run `workflow_dispatch`) and
      verify both the deploy and migrate steps pass

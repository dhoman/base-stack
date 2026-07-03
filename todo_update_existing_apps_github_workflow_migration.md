# TODO: Migrate existing downstream apps' GitHub deploy workflow (Supabase → Convex)

When the reactive-Convex work merges into `main`, the template's deploy workflow
changes from Supabase to Convex. Downstream apps **will not pick this up
automatically** (see "Why the sync skips it"). This is the checklist for
updating each existing app.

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
Still `strategy: "skip-if-modified"` (unchanged strategy, updated description).
This is the reason the change won't propagate automatically — see below.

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
Replace the downstream `deploy.yml` with the Convex version (see the three
options below).

---

## Why the sync skips it (important)

The `workflow-deploy` sync rule is `skip-if-modified`: the template sync will
**not** overwrite a downstream `deploy.yml` that differs from the template.
Every existing app currently has the **old Supabase** `deploy.yml`, which differs
— so the automated sync will **silently skip it** and those apps keep running the
dead Supabase workflow. You must update it deliberately, one of three ways.

---

## Three ways to update a downstream app's `deploy.yml`

### Option 1 — Manually replace (most explicit; recommended)
Copy the new `.github/workflows/deploy.yml` from base-stack into the app, commit,
done. Clearest intent, no changes to sync config.

### Option 2 — Delete downstream, let sync re-add it
Delete `.github/workflows/deploy.yml` in the downstream app first. On the next
sync, `skip-if-modified` sees no destination file and adds the fresh template
version.
- Pro: reuses the sync pipeline.
- Con: two steps (delete PR, then sync PR); easy to forget the delete.

### Option 3 — Temporarily force-replace via the manifest
In base-stack, change the `workflow-deploy` rule to `strategy: "replace"`, run one
sync so all downstream `deploy.yml` files are overwritten, then **flip it back to
`skip-if-modified`**.
- Pro: updates every app in one pass.
- Con: `replace` overwrites **any** local customization a downstream app made to
  its `deploy.yml` (not just the Supabase→Convex change). Only use if no app has
  bespoke deploy logic worth keeping. Remember to revert the strategy.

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
- [ ] Replace `.github/workflows/deploy.yml` (Option 1/2/3 above)
- [ ] Confirm Convex prod deployment has `CLERK_JWT_ISSUER_DOMAIN` (and
      `CLERK_WEBHOOK_SECRET` if the app uses the webhook) set via
      `npx convex env set --prod …`
- [ ] Trigger the workflow (push to `convex/**` or run `workflow_dispatch`) and
      verify both the deploy and migrate steps pass

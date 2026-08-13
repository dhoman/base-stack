import { Migrations } from "@convex-dev/migrations";
import { components, internal } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import schema from "./schema";

// One-off data migrations, run against production by the Deploy Convex workflow
// (.github/workflows/deploy.yml) after `npx convex deploy`.
//
// Backed by the @convex-dev/migrations component, which batches over the table
// with a resumable cursor and spans multiple mutation transactions. That is what
// makes a migration safe on a large table: a hand-rolled loop, however it reads,
// is stuck inside ONE transaction and hits its read/write ceiling.
//
// Excluded from template sync (globalExcludes in .template-sync/sync-manifest.json)
// because the migration list is per-project.
//
// Add a migration:
//   1. export it via migrations.define({ table, migrateOne })
//   2. append it to the runMigrations list below
// migrateOne runs once per document; return an object to apply it as a patch, or
// return nothing to leave the document alone. Completed migrations are recorded
// by the component and skipped on later runs, so runMigrations is safe to re-run.
//
// Dry run a single migration, never the series:
//   npx convex run migrations:<oneMigration> '{"dryRun": true}'
// Passing dryRun to runMigrations is accepted but only covers the first entry
// in the list, and the rest of the series is still chained afterwards. Dry runs
// are also unverified against a real deployment here, so treat the report as
// advisory and never as proof that prod would be left untouched.
// Run locally:  npm run convex:migrate
// Run in prod:  npm run convex:migrate:prod   (needs CONVEX_DEPLOY_KEY)
// Status:       npm run convex:migrations:list

// `schema` is not optional in practice: without it, any migration using
// customRange fails at run time, not compile time.
export const migrations = new Migrations<DataModel, typeof schema>(
  components.migrations,
  {
    schema,
  },
);

// Was "2026-03-05-backfill-profile-updated-at" under the previous hand-rolled
// runner. Idempotent: documents that already have the field are left untouched.
export const backfillProfileUpdatedAt = migrations.define({
  table: "profiles",
  migrateOne: async (_ctx, profile) => {
    if (!profile.updated_at) {
      return { updated_at: new Date().toISOString() };
    }
  },
});

// Runs in order, skipping any that have already completed. If one fails it stops
// rather than continuing; fix it and call this again to resume where it left off.
export const runMigrations = migrations.runner([
  internal.migrations.backfillProfileUpdatedAt,
]);

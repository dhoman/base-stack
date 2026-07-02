import { mutationGeneric, queryGeneric } from "convex/server";
import { v } from "convex/values";

const mutation = mutationGeneric;
const query = queryGeneric;

type Migration = {
  name: string;
  run: (ctx: any) => Promise<void>;
};

const migrations: Migration[] = [
  {
    name: "2026-03-05-backfill-profile-updated-at",
    run: async (ctx) => {
      const profiles = await ctx.db.query("profiles").collect();
      const now = new Date().toISOString();

      for (const profile of profiles) {
        if (!profile.updated_at) {
          await ctx.db.patch(profile._id, { updated_at: now });
        }
      }
    },
  },
];

export const listMigrations = query({
  args: {},
  handler: async (ctx) => {
    const executed = await ctx.db.query("app_migrations").collect();
    const executedNames = new Set(executed.map((entry: any) => entry.name));

    return migrations.map((migration) => ({
      name: migration.name,
      executed: executedNames.has(migration.name),
    }));
  },
});

export const runMigrations = mutation({
  args: {
    dryRun: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const results: Array<{ name: string; status: "executed" | "skipped" }> = [];
    const now = new Date().toISOString();

    for (const migration of migrations) {
      const existing = await ctx.db
        .query("app_migrations")
        .withIndex("by_name", (q: any) => q.eq("name", migration.name))
        .first();

      if (existing) {
        results.push({ name: migration.name, status: "skipped" });
        continue;
      }

      if (!args.dryRun) {
        await migration.run(ctx);
        await ctx.db.insert("app_migrations", {
          name: migration.name,
          executed_at: now,
        });
      }

      results.push({ name: migration.name, status: "executed" });
    }

    return {
      dryRun: !!args.dryRun,
      executed: results.filter((result) => result.status === "executed").length,
      skipped: results.filter((result) => result.status === "skipped").length,
      results,
    };
  },
});

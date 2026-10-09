import { internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { ensureOwnerRole } from "./lib/capabilities";

/**
 * Upsert a profile from a Clerk `user.created` / `user.updated` webhook.
 * Called only by the webhook handler in convex/http.ts (internal).
 */
export const upsertFromClerk = internalMutation({
  args: {
    clerkUserId: v.string(),
    email: v.union(v.string(), v.null()),
    name: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("profiles")
      .withIndex("by_clerk_user_id", (q) =>
        q.eq("clerk_user_id", args.clerkUserId),
      )
      .first();

    const now = new Date().toISOString();

    // Honors OWNER_CLERK_USER_IDS on the Convex deployment.
    await ensureOwnerRole(ctx, args.clerkUserId);

    if (existing) {
      await ctx.db.patch(existing._id, {
        email: args.email,
        name: args.name,
        updated_at: now,
      });
      return existing._id;
    }

    return ctx.db.insert("profiles", {
      clerk_user_id: args.clerkUserId,
      email: args.email,
      name: args.name,
      created_at: now,
      updated_at: now,
    });
  },
});

/**
 * Remove a profile from a Clerk `user.deleted` webhook.
 */
export const deleteFromClerk = internalMutation({
  args: {
    clerkUserId: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("profiles")
      .withIndex("by_clerk_user_id", (q) =>
        q.eq("clerk_user_id", args.clerkUserId),
      )
      .first();

    if (existing) {
      await ctx.db.delete(existing._id);
    }
  },
});

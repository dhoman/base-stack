import { v } from "convex/values";

import { internalMutation, query } from "./_generated/server";
import {
  assignRole,
  listCapabilities,
  unassignRole,
} from "./lib/capabilities";
import { subjectTypeValidator } from "./lib/capabilityTables";

/**
 * The caller's resolved capabilities, for UI only (see useCapability). Returns
 * an empty list when unauthenticated. Enforcement happens in each Convex
 * function via requireCapability, never from this result.
 */
export const getMyCapabilities = query({
  args: {},
  returns: v.array(v.string()),
  handler: async (ctx): Promise<string[]> => listCapabilities(ctx),
});

/**
 * Grant a role. Internal: run it from the CLI or dashboard, e.g.
 *   npx convex run capabilities:grantRole '{"subjectId": "user_123", "role": "owner"}'
 */
export const grantRole = internalMutation({
  args: {
    subjectId: v.string(),
    subjectType: v.optional(subjectTypeValidator),
    role: v.string(),
    grantedBy: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    await assignRole(
      ctx,
      { subject_type: args.subjectType ?? "user", subject_id: args.subjectId },
      args.role,
      args.grantedBy ?? "cli",
    );
    return null;
  },
});

/**
 * Revoke a role. Returns false if the subject did not have it.
 *   npx convex run capabilities:revokeRole '{"subjectId": "user_123", "role": "owner"}'
 */
export const revokeRole = internalMutation({
  args: {
    subjectId: v.string(),
    subjectType: v.optional(subjectTypeValidator),
    role: v.string(),
  },
  returns: v.boolean(),
  handler: async (ctx, args): Promise<boolean> =>
    unassignRole(
      ctx,
      { subject_type: args.subjectType ?? "user", subject_id: args.subjectId },
      args.role,
    ),
});

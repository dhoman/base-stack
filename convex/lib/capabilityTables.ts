import { defineTable } from "convex/server";
import { v } from "convex/values";

// Template-owned table definitions for the capabilities core. Synced with the
// `replace` strategy so the helpers in ./capabilities.ts and the tables they
// read stay in step. The schema itself is app-owned: include these with
// `...capabilityTables` in convex/schema.ts (see convex/CAPABILITIES.md).

export const subjectTypeValidator = v.union(v.literal("user"), v.literal("org"));

export const grantSourceValidator = v.union(
  v.literal("role"),
  v.literal("subscription"),
  v.literal("purchase"),
  v.literal("coupon"),
  v.literal("manual"),
);

export const capabilityTables = {
  role_assignments: defineTable({
    subject_type: subjectTypeValidator,
    subject_id: v.string(),
    role: v.string(),
    granted_by: v.string(),
    created_at: v.string(),
  }).index("by_subject_type_and_subject_id_and_role", [
    "subject_type",
    "subject_id",
    "role",
  ]),

  entitlement_grants: defineTable({
    subject_type: subjectTypeValidator,
    subject_id: v.string(),
    capability: v.string(),
    source: grantSourceValidator,
    source_ref: v.union(v.string(), v.null()),
    expires_at: v.union(v.string(), v.null()),
    revoked_at: v.union(v.string(), v.null()),
    created_at: v.string(),
  })
    .index("by_subject_type_and_subject_id", ["subject_type", "subject_id"])
    // Capability resolution reads with revoked_at === null, so revoked
    // history never counts toward the active-grant bound.
    .index("by_subject_type_and_subject_id_and_revoked_at", [
      "subject_type",
      "subject_id",
      "revoked_at",
    ])
    .index("by_source_and_source_ref", ["source", "source_ref"]),
};

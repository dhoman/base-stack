import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { billingTables } from "./lib/billingTables";
import { capabilityTables } from "./lib/capabilityTables";

export default defineSchema({
  // role_assignments and entitlement_grants (see convex/CAPABILITIES.md).
  ...capabilityTables,
  // billing_customers and purchases (see convex/BILLING.md).
  ...billingTables,

  // DEPRECATED. Bookkeeping for the hand-rolled migration runner that
  // @convex-dev/migrations replaced; the component tracks its own state now.
  // Kept only because Convex will not accept a schema that omits a table still
  // holding documents. Drop this table definition once the rows are deleted.
  app_migrations: defineTable({
    name: v.string(),
    executed_at: v.string(),
  }).index("by_name", ["name"]),

  profiles: defineTable({
    clerk_user_id: v.string(),
    email: v.union(v.string(), v.null()),
    name: v.union(v.string(), v.null()),
    created_at: v.string(),
    updated_at: v.string(),
  }).index("by_clerk_user_id", ["clerk_user_id"]),

  demo_todo_lists: defineTable({
    title: v.string(),
    description: v.union(v.string(), v.null()),
    owner_id: v.string(),
    created_at: v.string(),
    updated_at: v.string(),
  }).index("by_owner_created", ["owner_id", "created_at"]),

  demo_todo_items: defineTable({
    title: v.string(),
    description: v.union(v.string(), v.null()),
    completed: v.boolean(),
    list_id: v.id("demo_todo_lists"),
    sort_order: v.number(),
    created_at: v.string(),
    updated_at: v.string(),
    completed_at: v.union(v.string(), v.null()),
  })
    .index("by_list_sort", ["list_id", "sort_order"])
    .index("by_list", ["list_id"]),
});

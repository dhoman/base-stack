import { query, mutation } from "./_generated/server";
import { QueryCtx, MutationCtx } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { requireCapability } from "./lib/capabilities";

function normalizeDoc<T extends { _id: unknown; _creationTime: number }>(
  doc: T,
): Omit<T, "_id" | "_creationTime"> & { id: T["_id"] } {
  const { _id, _creationTime, ...rest } = doc;
  return {
    id: _id,
    ...rest,
  } as Omit<T, "_id" | "_creationTime"> & { id: T["_id"] };
}

/** Returns the Clerk user id (subject) for the authenticated caller, or throws. */
async function requireUserId(ctx: QueryCtx | MutationCtx): Promise<string> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error("Not authenticated");
  }
  return identity.subject;
}

async function requireListOwner(
  ctx: QueryCtx | MutationCtx,
  listId: Id<"demo_todo_lists">,
  userId: string,
): Promise<Doc<"demo_todo_lists">> {
  const list = await ctx.db.get(listId);
  if (!list || list.owner_id !== userId) {
    throw new Error("List not found or access denied");
  }
  return list;
}

async function requireItemAndListOwner(
  ctx: QueryCtx | MutationCtx,
  itemId: Id<"demo_todo_items">,
  userId: string,
): Promise<Doc<"demo_todo_items">> {
  const item = await ctx.db.get(itemId);
  if (!item) {
    throw new Error("Item not found");
  }

  await requireListOwner(ctx, item.list_id, userId);
  return item;
}

export const getProfile = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);

    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_clerk_user_id", (q) => q.eq("clerk_user_id", userId))
      .first();

    return profile ? normalizeDoc(profile) : null;
  },
});

export const getTodoLists = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);

    const lists = await ctx.db
      .query("demo_todo_lists")
      .withIndex("by_owner_created", (q) => q.eq("owner_id", userId))
      .order("desc")
      .collect();

    return lists.map(normalizeDoc);
  },
});

export const createTodoList = mutation({
  args: {
    title: v.string(),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    // Demo of the capabilities pattern: creating lists needs "todos.write".
    await requireCapability(ctx, "todos.write");

    const now = new Date().toISOString();
    const listId = await ctx.db.insert("demo_todo_lists", {
      title: args.title,
      description: args.description ?? null,
      owner_id: userId,
      created_at: now,
      updated_at: now,
    });

    const created = await ctx.db.get(listId);
    if (!created) {
      throw new Error("Failed to create list");
    }

    return normalizeDoc(created);
  },
});

export const deleteTodoList = mutation({
  args: {
    listId: v.id("demo_todo_lists"),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    await requireListOwner(ctx, args.listId, userId);

    const items = await ctx.db
      .query("demo_todo_items")
      .withIndex("by_list", (q) => q.eq("list_id", args.listId))
      .collect();

    for (const item of items) {
      await ctx.db.delete(item._id);
    }

    await ctx.db.delete(args.listId);
    return null;
  },
});

export const getTodoItems = query({
  args: {
    listId: v.id("demo_todo_lists"),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    await requireListOwner(ctx, args.listId, userId);

    const items = await ctx.db
      .query("demo_todo_items")
      .withIndex("by_list_sort", (q) => q.eq("list_id", args.listId))
      .collect();

    return items.map(normalizeDoc);
  },
});

export const createTodoItem = mutation({
  args: {
    listId: v.id("demo_todo_lists"),
    title: v.string(),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    await requireListOwner(ctx, args.listId, userId);

    const existingItems = await ctx.db
      .query("demo_todo_items")
      .withIndex("by_list_sort", (q) => q.eq("list_id", args.listId))
      .collect();

    const nextSortOrder =
      existingItems.length === 0
        ? 0
        : Math.max(...existingItems.map((item) => item.sort_order)) + 1;

    const now = new Date().toISOString();
    const itemId = await ctx.db.insert("demo_todo_items", {
      title: args.title,
      description: args.description ?? null,
      completed: false,
      list_id: args.listId,
      sort_order: nextSortOrder,
      created_at: now,
      updated_at: now,
      completed_at: null,
    });

    const created = await ctx.db.get(itemId);
    if (!created) {
      throw new Error("Failed to create item");
    }

    return normalizeDoc(created);
  },
});

export const updateTodoItem = mutation({
  args: {
    itemId: v.id("demo_todo_items"),
    title: v.optional(v.string()),
    description: v.optional(v.union(v.string(), v.null())),
    completed: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const item = await requireItemAndListOwner(ctx, args.itemId, userId);

    const patch: {
      title?: string;
      description?: string | null;
      completed?: boolean;
      completed_at?: string | null;
      updated_at: string;
    } = {
      updated_at: new Date().toISOString(),
    };

    if (args.title !== undefined) {
      patch.title = args.title;
    }

    if (args.description !== undefined) {
      patch.description = args.description;
    }

    if (args.completed !== undefined) {
      patch.completed = args.completed;
      patch.completed_at = args.completed ? new Date().toISOString() : null;
    }

    await ctx.db.patch(item._id, patch);

    const updated = await ctx.db.get(item._id);
    if (!updated) {
      throw new Error("Failed to update item");
    }

    return normalizeDoc(updated);
  },
});

export const deleteTodoItem = mutation({
  args: {
    itemId: v.id("demo_todo_items"),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const item = await requireItemAndListOwner(ctx, args.itemId, userId);
    await ctx.db.delete(item._id);
    return null;
  },
});

export const reorderTodoItem = mutation({
  args: {
    itemId: v.id("demo_todo_items"),
    direction: v.union(v.literal("up"), v.literal("down")),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const item = await requireItemAndListOwner(ctx, args.itemId, userId);

    const items = await ctx.db
      .query("demo_todo_items")
      .withIndex("by_list_sort", (q) => q.eq("list_id", item.list_id))
      .collect();

    if (items.length < 2) {
      return null;
    }

    const currentIndex = items.findIndex((i) => i._id === item._id);
    if (currentIndex === -1) {
      return null;
    }

    const targetIndex =
      args.direction === "up" ? currentIndex - 1 : currentIndex + 1;

    if (targetIndex < 0 || targetIndex >= items.length) {
      return null;
    }

    const current = items[currentIndex];
    const target = items[targetIndex];
    const now = new Date().toISOString();

    await ctx.db.patch(current._id, {
      sort_order: target.sort_order,
      updated_at: now,
    });

    await ctx.db.patch(target._id, {
      sort_order: current.sort_order,
      updated_at: now,
    });

    return null;
  },
});

import { mutationGeneric, queryGeneric } from "convex/server";
import { v } from "convex/values";

const query = queryGeneric;
const mutation = mutationGeneric;

function normalizeDoc<T extends { _id: string; _creationTime: number }>(doc: T) {
  const { _id, _creationTime, ...rest } = doc;
  return {
    id: _id,
    ...rest,
  };
}

async function requireListOwner(ctx: any, listId: any, userId: string) {
  const list = await ctx.db.get(listId);
  if (!list || list.owner_id !== userId) {
    throw new Error("List not found or access denied");
  }
  return list;
}

async function requireItemAndListOwner(ctx: any, itemId: any, userId: string) {
  const item = await ctx.db.get(itemId);
  if (!item) {
    throw new Error("Item not found");
  }

  await requireListOwner(ctx, item.list_id, userId);
  return item;
}

export const getProfile = query({
  args: {
    userId: v.string(),
  },
  handler: async (ctx, args) => {
    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_clerk_user_id", (q: any) => q.eq("clerk_user_id", args.userId))
      .first();

    return profile ? normalizeDoc(profile) : null;
  },
});

export const ensureProfile = mutation({
  args: {
    userId: v.string(),
    email: v.string(),
    name: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("profiles")
      .withIndex("by_clerk_user_id", (q: any) => q.eq("clerk_user_id", args.userId))
      .first();

    if (existing) {
      return normalizeDoc(existing);
    }

    const now = new Date().toISOString();
    const profileId = await ctx.db.insert("profiles", {
      clerk_user_id: args.userId,
      email: args.email,
      name: args.name ?? null,
      created_at: now,
      updated_at: now,
    });

    const created = await ctx.db.get(profileId);
    if (!created) {
      throw new Error("Failed to create profile");
    }

    return normalizeDoc(created);
  },
});

export const getTodoLists = query({
  args: {
    userId: v.string(),
  },
  handler: async (ctx, args) => {
    const lists = await ctx.db
      .query("demo_todo_lists")
      .withIndex("by_owner_created", (q: any) => q.eq("owner_id", args.userId))
      .order("desc")
      .collect();

    return lists.map(normalizeDoc);
  },
});

export const createTodoList = mutation({
  args: {
    userId: v.string(),
    title: v.string(),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = new Date().toISOString();
    const listId = await ctx.db.insert("demo_todo_lists", {
      title: args.title,
      description: args.description ?? null,
      owner_id: args.userId,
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
    userId: v.string(),
    listId: v.id("demo_todo_lists"),
  },
  handler: async (ctx, args) => {
    await requireListOwner(ctx, args.listId, args.userId);

    const items = await ctx.db
      .query("demo_todo_items")
      .withIndex("by_list", (q: any) => q.eq("list_id", args.listId))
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
    userId: v.string(),
    listId: v.id("demo_todo_lists"),
  },
  handler: async (ctx, args) => {
    await requireListOwner(ctx, args.listId, args.userId);

    const items = await ctx.db
      .query("demo_todo_items")
      .withIndex("by_list_sort", (q: any) => q.eq("list_id", args.listId))
      .collect();

    return items.map(normalizeDoc);
  },
});

export const createTodoItem = mutation({
  args: {
    userId: v.string(),
    listId: v.id("demo_todo_lists"),
    title: v.string(),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireListOwner(ctx, args.listId, args.userId);

    const existingItems = await ctx.db
      .query("demo_todo_items")
      .withIndex("by_list_sort", (q: any) => q.eq("list_id", args.listId))
      .collect();

    const nextSortOrder =
      existingItems.length === 0
        ? 0
        : Math.max(...existingItems.map((item: any) => item.sort_order)) + 1;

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
    userId: v.string(),
    itemId: v.id("demo_todo_items"),
    title: v.optional(v.string()),
    description: v.optional(v.union(v.string(), v.null())),
    completed: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const item = await requireItemAndListOwner(ctx, args.itemId, args.userId);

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
    userId: v.string(),
    itemId: v.id("demo_todo_items"),
  },
  handler: async (ctx, args) => {
    const item = await requireItemAndListOwner(ctx, args.itemId, args.userId);
    await ctx.db.delete(item._id);
    return null;
  },
});

export const reorderTodoItem = mutation({
  args: {
    userId: v.string(),
    itemId: v.id("demo_todo_items"),
    direction: v.union(v.literal("up"), v.literal("down")),
  },
  handler: async (ctx, args) => {
    const item = await requireItemAndListOwner(ctx, args.itemId, args.userId);

    const items = await ctx.db
      .query("demo_todo_items")
      .withIndex("by_list_sort", (q: any) => q.eq("list_id", item.list_id))
      .collect();

    if (items.length < 2) {
      return null;
    }

    const currentIndex = items.findIndex((i: any) => i._id === item._id);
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

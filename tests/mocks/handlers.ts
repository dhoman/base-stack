import { http, HttpResponse } from "msw";
import type { Profile, TodoList, TodoItem } from "@/lib/types";
import {
  createMockProfile,
  createMockTodoList,
  createMockTodoItem,
} from "./supabase";

// In-memory data store for tests
let mockProfile: Profile | null = createMockProfile();
let mockLists: TodoList[] = [
  createMockTodoList({ id: "list-1", title: "My First List" }),
];
let mockItems: TodoItem[] = [
  createMockTodoItem({
    id: "item-1",
    title: "First Task",
    list_id: "list-1",
    sort_order: 0,
  }),
  createMockTodoItem({
    id: "item-2",
    title: "Second Task",
    list_id: "list-1",
    sort_order: 1,
  }),
];

// Control functions for tests
export const mswDataStore = {
  setProfile: (profile: Profile | null) => {
    mockProfile = profile;
  },
  setLists: (lists: TodoList[]) => {
    mockLists = lists;
  },
  setItems: (items: TodoItem[]) => {
    mockItems = items;
  },
  reset: () => {
    mockProfile = createMockProfile();
    mockLists = [createMockTodoList({ id: "list-1", title: "My First List" })];
    mockItems = [
      createMockTodoItem({
        id: "item-1",
        title: "First Task",
        list_id: "list-1",
        sort_order: 0,
      }),
      createMockTodoItem({
        id: "item-2",
        title: "Second Task",
        list_id: "list-1",
        sort_order: 1,
      }),
    ];
  },
  getProfile: () => mockProfile,
  getLists: () => mockLists,
  getItems: () => mockItems,
};

export const handlers = [
  // Profile routes
  http.get("/api/todos/profile", () => {
    if (!mockProfile) {
      return HttpResponse.json({ error: "Not found" }, { status: 404 });
    }
    return HttpResponse.json(mockProfile);
  }),

  http.post("/api/todos/profile", async ({ request }) => {
    const body = (await request.json()) as { email: string; name?: string };
    mockProfile = createMockProfile({
      email: body.email,
      name: body.name ?? null,
    });
    return HttpResponse.json(mockProfile);
  }),

  // List routes
  http.get("/api/todos/lists", () => {
    return HttpResponse.json(mockLists);
  }),

  http.post("/api/todos/lists", async ({ request }) => {
    const body = (await request.json()) as {
      title: string;
      description?: string;
    };
    const newList = createMockTodoList({
      id: `list-${Date.now()}`,
      title: body.title,
      description: body.description ?? null,
    });
    mockLists = [newList, ...mockLists];
    return HttpResponse.json(newList);
  }),

  http.delete("/api/todos/lists/:listId", ({ params }) => {
    const { listId } = params;
    mockLists = mockLists.filter((list) => list.id !== listId);
    mockItems = mockItems.filter((item) => item.list_id !== listId);
    return HttpResponse.json({ success: true });
  }),

  // Items routes
  http.get("/api/todos/lists/:listId/items", ({ params }) => {
    const { listId } = params;
    const items = mockItems
      .filter((item) => item.list_id === listId)
      .sort((a, b) => a.sort_order - b.sort_order);
    return HttpResponse.json(items);
  }),

  http.post("/api/todos/lists/:listId/items", async ({ request, params }) => {
    const { listId } = params;
    const body = (await request.json()) as {
      title: string;
      description?: string;
    };
    const listItems = mockItems.filter((item) => item.list_id === listId);
    const maxSortOrder = Math.max(0, ...listItems.map((i) => i.sort_order));
    const newItem = createMockTodoItem({
      id: `item-${Date.now()}`,
      title: body.title,
      description: body.description ?? null,
      list_id: listId as string,
      sort_order: maxSortOrder + 1,
    });
    mockItems = [...mockItems, newItem];
    return HttpResponse.json(newItem);
  }),

  http.patch("/api/todos/items/:itemId", async ({ request, params }) => {
    const { itemId } = params;
    const body = (await request.json()) as Partial<TodoItem>;
    const itemIndex = mockItems.findIndex((item) => item.id === itemId);
    if (itemIndex === -1) {
      return HttpResponse.json({ error: "Not found" }, { status: 404 });
    }
    mockItems[itemIndex] = {
      ...mockItems[itemIndex],
      ...body,
      updated_at: new Date().toISOString(),
      completed_at: body.completed ? new Date().toISOString() : null,
    };
    return HttpResponse.json(mockItems[itemIndex]);
  }),

  http.delete("/api/todos/items/:itemId", ({ params }) => {
    const { itemId } = params;
    mockItems = mockItems.filter((item) => item.id !== itemId);
    return HttpResponse.json({ success: true });
  }),

  http.post("/api/todos/items/:itemId/reorder", async ({ request, params }) => {
    const { itemId } = params;
    const body = (await request.json()) as { direction: "up" | "down" };
    const item = mockItems.find((i) => i.id === itemId);
    if (!item) {
      return HttpResponse.json({ error: "Not found" }, { status: 404 });
    }

    const listItems = mockItems
      .filter((i) => i.list_id === item.list_id)
      .sort((a, b) => a.sort_order - b.sort_order);
    const currentIndex = listItems.findIndex((i) => i.id === itemId);

    if (body.direction === "up" && currentIndex > 0) {
      const prevItem = listItems[currentIndex - 1];
      const tempOrder = item.sort_order;
      item.sort_order = prevItem.sort_order;
      prevItem.sort_order = tempOrder;
    } else if (
      body.direction === "down" &&
      currentIndex < listItems.length - 1
    ) {
      const nextItem = listItems[currentIndex + 1];
      const tempOrder = item.sort_order;
      item.sort_order = nextItem.sort_order;
      nextItem.sort_order = tempOrder;
    }

    return HttpResponse.json({ success: true });
  }),
];

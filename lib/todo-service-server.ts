import { anyApi } from "convex/server";
import type { TodoList, TodoItem, Profile } from "@/lib/types";
import { createConvexClient } from "@/lib/convex/client";

export function createTodoService(userId: string) {
  const convex = createConvexClient();

  return {
    async createProfile(clerkUserId: string, email: string, name?: string): Promise<Profile> {
      return convex.mutation(anyApi.todos.ensureProfile, {
        userId: clerkUserId,
        email,
        name,
      });
    },

    async getProfile(): Promise<Profile | null> {
      return convex.query(anyApi.todos.getProfile, { userId });
    },

    async ensureProfile(clerkUserId: string, email: string, name?: string): Promise<Profile> {
      return convex.mutation(anyApi.todos.ensureProfile, {
        userId: clerkUserId,
        email,
        name,
      });
    },

    async getTodoLists(): Promise<TodoList[]> {
      return convex.query(anyApi.todos.getTodoLists, { userId });
    },

    async createTodoList(title: string, description?: string): Promise<TodoList> {
      return convex.mutation(anyApi.todos.createTodoList, {
        userId,
        title,
        description,
      });
    },

    async deleteTodoList(listId: string): Promise<void> {
      await convex.mutation(anyApi.todos.deleteTodoList, { userId, listId });
    },

    async getTodoItems(listId: string): Promise<TodoItem[]> {
      return convex.query(anyApi.todos.getTodoItems, { userId, listId });
    },

    async createTodoItem(listId: string, title: string, description?: string): Promise<TodoItem> {
      return convex.mutation(anyApi.todos.createTodoItem, {
        userId,
        listId,
        title,
        description,
      });
    },

    async updateTodoItem(
      itemId: string,
      updates: Partial<Pick<TodoItem, "title" | "description" | "completed">>,
    ): Promise<TodoItem> {
      return convex.mutation(anyApi.todos.updateTodoItem, {
        userId,
        itemId,
        title: updates.title,
        description: updates.description,
        completed: updates.completed,
      });
    },

    async deleteTodoItem(itemId: string): Promise<void> {
      await convex.mutation(anyApi.todos.deleteTodoItem, { userId, itemId });
    },

    async reorderTodoItem(itemId: string, direction: "up" | "down"): Promise<void> {
      await convex.mutation(anyApi.todos.reorderTodoItem, {
        userId,
        itemId,
        direction,
      });
    },
  };
}

export type TodoService = ReturnType<typeof createTodoService>;

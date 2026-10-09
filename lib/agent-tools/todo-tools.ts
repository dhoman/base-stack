import { z } from "zod/v4";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  createAgentToolRegistry,
  defineAgentTool,
  type AgentToolRegistry,
} from "@/lib/agent-tools/registry";

// Demo agent tools for the todos domain. App-owned, like convex/todos.ts:
// template sync does not copy this file. Each tool calls an existing Convex
// function, which does its own auth, ownership and capability checks.

const listTodoLists = defineAgentTool({
  name: "list_todo_lists",
  title: "List todo lists",
  description:
    "List the signed-in user's todo lists, newest first, with each list's items. Use the returned ids with the other todo tools.",
  input: z.object({}),
  capability: null,
  destructive: false,
  readOnly: true,
  run: async (client) => {
    const lists = await client.query(api.todos.getTodoLists, {});
    return Promise.all(
      lists.map(async (list) => {
        const items = await client.query(api.todos.getTodoItems, {
          listId: list.id,
        });
        return {
          id: list.id,
          title: list.title,
          description: list.description,
          items: items.map((item) => ({
            id: item.id,
            title: item.title,
            completed: item.completed,
          })),
        };
      }),
    );
  },
});

const createTodo = defineAgentTool({
  name: "create_todo",
  title: "Create todo",
  description: "Add a todo item to the end of one of the user's lists.",
  input: z.object({
    listId: z.string().describe("Id of the list, from list_todo_lists"),
    title: z.string().min(1).describe("Short title of the todo"),
    description: z.string().optional().describe("Optional details"),
  }),
  capability: "todos.write",
  destructive: false,
  run: async (client, args) => {
    const item = await client.mutation(api.todos.createTodoItem, {
      listId: args.listId as Id<"demo_todo_lists">,
      title: args.title,
      description: args.description,
    });
    return { id: item.id, title: item.title };
  },
});

const completeTodo = defineAgentTool({
  name: "complete_todo",
  title: "Complete todo",
  description:
    "Mark a todo item as done, or as not done when completed is false.",
  input: z.object({
    itemId: z.string().describe("Id of the todo item, from list_todo_lists"),
    completed: z.boolean().default(true),
  }),
  capability: "todos.write",
  destructive: false,
  run: async (client, args) => {
    const item = await client.mutation(api.todos.updateTodoItem, {
      itemId: args.itemId as Id<"demo_todo_items">,
      completed: args.completed,
    });
    return { id: item.id, completed: item.completed };
  },
});

const deleteTodo = defineAgentTool({
  name: "delete_todo",
  title: "Delete todo",
  description:
    "Permanently delete a todo item. The user is asked to confirm first.",
  input: z.object({
    itemId: z.string().describe("Id of the todo item, from list_todo_lists"),
  }),
  capability: "todos.write",
  destructive: true,
  run: async (client, args) => {
    await client.mutation(api.todos.deleteTodoItem, {
      itemId: args.itemId as Id<"demo_todo_items">,
    });
    return { deleted: args.itemId };
  },
});

export const todoAgentTools: AgentToolRegistry = createAgentToolRegistry([
  listTodoLists,
  createTodo,
  completeTodo,
  deleteTodo,
]);

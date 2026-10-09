import { describe, it, expect, vi } from "vitest";
import { getFunctionName } from "convex/server";

import type { AgentTool, AgentToolClient } from "@/lib/agent-tools/registry";
import { todoAgentTools } from "@/lib/agent-tools/todo-tools";

function tool(name: string): AgentTool {
  const found = todoAgentTools.tools.find((t) => t.name === name);
  if (!found) throw new Error(`missing tool ${name}`);
  return found;
}

function fakeClient(): {
  client: AgentToolClient;
  calls: { fn: string; args: unknown }[];
} {
  const calls: { fn: string; args: unknown }[] = [];
  const record =
    (result: (fn: string) => unknown) =>
    async (ref: unknown, args: unknown): Promise<unknown> => {
      const fn = getFunctionName(ref as never);
      calls.push({ fn, args });
      return result(fn);
    };
  const client = {
    query: vi.fn(
      record((fn) =>
        fn === "todos:getTodoLists"
          ? [{ id: "l1", title: "Home", description: null, owner_id: "u" }]
          : [{ id: "i1", title: "Milk", completed: false, sort_order: 0 }],
      ),
    ),
    mutation: vi.fn(
      record(() => ({ id: "i1", title: "Milk", completed: true })),
    ),
  };
  return { client: client as unknown as AgentToolClient, calls };
}

describe("todo agent tools", () => {
  it("gate writes on todos.write and confirm deletes", () => {
    expect(
      todoAgentTools.tools.map((t) => [t.name, t.capability, t.destructive]),
    ).toEqual([
      ["list_todo_lists", null, false],
      ["create_todo", "todos.write", false],
      ["complete_todo", "todos.write", false],
      ["delete_todo", "todos.write", true],
    ]);
  });

  it("list_todo_lists returns lists with their items", async () => {
    const { client, calls } = fakeClient();
    const result = await tool("list_todo_lists").prepare({}).run(client);
    expect(result).toEqual([
      {
        id: "l1",
        title: "Home",
        description: null,
        items: [{ id: "i1", title: "Milk", completed: false }],
      },
    ]);
    expect(calls.map((c) => c.fn)).toEqual([
      "todos:getTodoLists",
      "todos:getTodoItems",
    ]);
  });

  it("call the matching Convex mutations", async () => {
    const { client, calls } = fakeClient();
    await tool("create_todo")
      .prepare({ listId: "l1", title: "Milk" })
      .run(client);
    await tool("complete_todo").prepare({ itemId: "i1" }).run(client);
    await tool("delete_todo").prepare({ itemId: "i1" }).run(client);
    expect(calls).toEqual([
      {
        fn: "todos:createTodoItem",
        args: { listId: "l1", title: "Milk", description: undefined },
      },
      { fn: "todos:updateTodoItem", args: { itemId: "i1", completed: true } },
      { fn: "todos:deleteTodoItem", args: { itemId: "i1" } },
    ]);
  });
});

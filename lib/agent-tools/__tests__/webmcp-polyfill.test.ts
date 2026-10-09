import { describe, it, expect, afterEach, vi } from "vitest";
import {
  cleanupWebMCPPolyfill,
  initializeWebMCPPolyfill,
} from "@mcp-b/webmcp-polyfill";
import { z } from "zod/v4";

import { bindAgentTool } from "@/lib/agent-tools/bind-tool";
import { defineAgentTool } from "@/lib/agent-tools/registry";
import { createWebMcpTransport } from "@/lib/agent-tools/webmcp-transport";

// Runs the transport against the real @mcp-b/webmcp-polyfill rather than the
// fake, to catch drift between our reading of the API and the package.

type PolyfillTool = { name: string; annotations?: object };
type PolyfillContext = {
  getTools: () => Promise<PolyfillTool[]>;
  // Chromium's optional extension, which the polyfill implements.
  executeTool: (tool: PolyfillTool, inputJson: string) => Promise<string | null>;
};

const client = {
  query: vi.fn(),
  mutation: vi.fn().mockResolvedValue(null),
};

const listThings = defineAgentTool({
  name: "list_things",
  description: "List things",
  input: z.object({ prefix: z.string().default("") }),
  capability: null,
  destructive: false,
  readOnly: true,
  run: async (_client, args) => [
    { id: "t1", title: `${args.prefix}one` },
    { id: "t2", title: `${args.prefix}two` },
  ],
});

const getCount = defineAgentTool({
  name: "get_count",
  description: "Count things",
  input: z.object({}),
  capability: null,
  destructive: false,
  readOnly: true,
  run: async () => ({ count: 2 }),
});

const deleteThing = defineAgentTool({
  name: "delete_thing",
  description: "Delete a thing",
  input: z.object({ id: z.string() }),
  capability: null,
  destructive: true,
  run: (c, args) => c.mutation("things:delete" as never, args as never),
});

async function setup(
  confirm: () => Promise<boolean>,
): Promise<{ modelContext: PolyfillContext; registration: AbortController }> {
  const transport = createWebMcpTransport({
    loadPolyfill: async () => initializeWebMCPPolyfill(),
  });
  expect(await transport.connect()).toBe(true);
  const registration = new AbortController();
  for (const tool of [listThings, getCount, deleteThing]) {
    await transport.register(
      bindAgentTool(tool, client, confirm),
      registration.signal,
    );
  }
  const modelContext = (
    document as unknown as { modelContext: PolyfillContext }
  ).modelContext;
  return { modelContext, registration };
}

async function execute(
  modelContext: PolyfillContext,
  name: string,
  input: unknown,
): Promise<string | null> {
  const tool = (await modelContext.getTools()).find((t) => t.name === name);
  if (!tool) throw new Error(`${name} is not registered`);
  return modelContext.executeTool(tool, JSON.stringify(input));
}

describe("WebMCP transport with @mcp-b/webmcp-polyfill", () => {
  afterEach(() => {
    cleanupWebMCPPolyfill();
    client.mutation.mockClear();
  });

  it("registers through the polyfill and unregisters on abort", async () => {
    const { modelContext, registration } = await setup(async () => true);

    // consequentialHint is in the draft but not the polyfill; it must not reject.
    const tools = await modelContext.getTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      "delete_thing",
      "get_count",
      "list_things",
    ]);
    expect(
      tools.find((tool) => tool.name === "list_things")?.annotations,
    ).toMatchObject({ readOnlyHint: true });

    registration.abort();
    expect(await modelContext.getTools()).toEqual([]);
  });

  it("passes parsed input and returns array and object results as JSON", async () => {
    const { modelContext } = await setup(async () => true);

    const list = await execute(modelContext, "list_things", { prefix: "a-" });
    expect(JSON.parse(list ?? "")).toEqual([
      { id: "t1", title: "a-one" },
      { id: "t2", title: "a-two" },
    ]);

    const count = await execute(modelContext, "get_count", {});
    expect(JSON.parse(count ?? "")).toEqual({ count: 2 });
  });

  it("rejects with a readable message for invalid input", async () => {
    const { modelContext } = await setup(async () => true);
    await expect(
      execute(modelContext, "delete_thing", { id: 42 }),
    ).rejects.toThrow(/Invalid input for delete_thing/);
    expect(client.mutation).not.toHaveBeenCalled();
  });

  it("rejects a destructive call the user declines, without running it", async () => {
    const { modelContext } = await setup(async () => false);
    await expect(
      execute(modelContext, "delete_thing", { id: "t1" }),
    ).rejects.toThrow(/declined to run delete_thing/);
    expect(client.mutation).not.toHaveBeenCalled();
  });

  it("runs a destructive call the user allows", async () => {
    const { modelContext } = await setup(async () => true);
    await execute(modelContext, "delete_thing", { id: "t1" });
    expect(client.mutation).toHaveBeenCalledWith("things:delete", { id: "t1" });
  });
});

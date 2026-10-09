import { describe, it, expect, vi } from "vitest";
import { z } from "zod/v4";

import { bindAgentTool } from "@/lib/agent-tools/bind-tool";
import {
  AgentToolInputError,
  createAgentToolRegistry,
  defineAgentTool,
} from "@/lib/agent-tools/registry";
import { createWebMcpTransport, findModelContext } from "@/lib/agent-tools/webmcp-transport";
import { FakeModelContext } from "@/tests/mocks/model-context";

const readTool = defineAgentTool({
  name: "read_things",
  description: "Read",
  input: z.object({}),
  capability: null,
  destructive: false,
  readOnly: true,
  run: async () => "read",
});

const writeTool = defineAgentTool({
  name: "write_thing",
  description: "Write",
  input: z.object({
    title: z.string().min(1).describe("Title"),
    done: z.boolean().default(false),
  }),
  capability: "things.write",
  destructive: false,
  run: async (_client, args) => args,
});

const deleteTool = defineAgentTool({
  name: "delete_thing",
  description: "Delete",
  input: z.object({ id: z.string() }),
  capability: "things.write",
  destructive: true,
  run: async (client, args) => client.mutation("things:delete" as never, args as never),
});

const client = { query: vi.fn(), mutation: vi.fn().mockResolvedValue(null) };

describe("defineAgentTool", () => {
  it("converts the input schema to JSON Schema", () => {
    expect(writeTool.inputSchema).toEqual({
      type: "object",
      properties: {
        title: { type: "string", minLength: 1, description: "Title" },
        done: { type: "boolean", default: false },
      },
      required: ["title"],
    });
  });

  it("validates input and applies defaults before run", async () => {
    const call = writeTool.prepare({ title: "Hi" });
    expect(call.args).toEqual({ title: "Hi", done: false });
    expect(await call.run(client)).toEqual({ title: "Hi", done: false });
  });

  it("rejects invalid input with a readable error", () => {
    expect(() => writeTool.prepare({ title: "" })).toThrow(AgentToolInputError);
    expect(() => writeTool.prepare({ title: 3 })).toThrow(/write_thing/);
  });
});

describe("createAgentToolRegistry", () => {
  const registry = createAgentToolRegistry([readTool, writeTool, deleteTool]);
  const names = (caps: string[]): string[] =>
    registry.usableWith(caps).map((tool) => tool.name);

  it("offers nothing without agent.access", () => {
    expect(names([])).toEqual([]);
    expect(names(["things.write"])).toEqual([]);
  });

  it("filters by each tool's capability", () => {
    expect(names(["agent.access"])).toEqual(["read_things"]);
    expect(names(["agent.access", "things.write"])).toEqual([
      "read_things",
      "write_thing",
      "delete_thing",
    ]);
  });

  it("treats the owner wildcard as having agent.access", () => {
    expect(names(["*"])).toHaveLength(3);
  });

  it("rejects duplicate tool names", () => {
    expect(() => createAgentToolRegistry([readTool, readTool])).toThrow(
      /Duplicate agent tool name: read_things/,
    );
  });
});

describe("bindAgentTool", () => {
  const signal = (): AbortSignal => new AbortController().signal;

  it("runs non-destructive tools without asking", async () => {
    const confirm = vi.fn();
    const bound = bindAgentTool(writeTool, client, confirm);
    expect(await bound.execute({ title: "A" }, signal())).toEqual({
      title: "A",
      done: false,
    });
    expect(confirm).not.toHaveBeenCalled();
  });

  it("runs a destructive tool only after approval", async () => {
    client.mutation.mockClear();
    const confirm = vi.fn().mockResolvedValue(true);
    const bound = bindAgentTool(deleteTool, client, confirm);
    await bound.execute({ id: "x" }, signal());
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({ tool: deleteTool, args: { id: "x" } }),
    );
    expect(client.mutation).toHaveBeenCalledTimes(1);
  });

  it("does not run a destructive tool the user declines", async () => {
    client.mutation.mockClear();
    const bound = bindAgentTool(
      deleteTool,
      client,
      vi.fn().mockResolvedValue(false),
    );
    await expect(bound.execute({ id: "x" }, signal())).rejects.toThrow(
      /declined to run delete_thing/,
    );
    expect(client.mutation).not.toHaveBeenCalled();
  });

  it("does not run when the call is aborted during confirmation", async () => {
    client.mutation.mockClear();
    const controller = new AbortController();
    const bound = bindAgentTool(deleteTool, client, async () => {
      controller.abort();
      return true;
    });
    await expect(bound.execute({ id: "x" }, controller.signal)).rejects.toThrow();
    expect(client.mutation).not.toHaveBeenCalled();
  });

  it("validates input before asking for confirmation", async () => {
    const confirm = vi.fn();
    const bound = bindAgentTool(deleteTool, client, confirm);
    await expect(bound.execute({}, signal())).rejects.toThrow(
      AgentToolInputError,
    );
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe("WebMCP transport", () => {
  it("prefers document.modelContext over navigator.modelContext", () => {
    const fromDocument = new FakeModelContext();
    const fromNavigator = new FakeModelContext();
    expect(
      findModelContext(
        { modelContext: fromDocument } as unknown as Document,
        { modelContext: fromNavigator } as unknown as Navigator,
      ),
    ).toBe(fromDocument);
    expect(
      findModelContext(
        {} as Document,
        { modelContext: fromNavigator } as unknown as Navigator,
      ),
    ).toBe(fromNavigator);
    expect(findModelContext({} as Document, {} as Navigator)).toBeNull();
  });

  it("loads the polyfill only when no modelContext exists", async () => {
    const modelContext = new FakeModelContext();
    let installed: FakeModelContext | null = null;
    const loadPolyfill = vi.fn(async () => {
      installed = modelContext;
    });
    const transport = createWebMcpTransport({
      find: () => installed,
      loadPolyfill,
    });
    expect(await transport.connect()).toBe(true);
    expect(await transport.connect()).toBe(true);
    expect(loadPolyfill).toHaveBeenCalledTimes(1);
  });

  it("reports unavailable when the polyfill installs nothing", async () => {
    const transport = createWebMcpTransport({
      find: () => null,
      loadPolyfill: async () => {},
    });
    expect(await transport.connect()).toBe(false);
  });

  it("registers with annotations and unregisters on abort", async () => {
    const modelContext = new FakeModelContext();
    const transport = createWebMcpTransport({ find: () => modelContext });
    const controller = new AbortController();
    const confirm = vi.fn().mockResolvedValue(true);

    await transport.register(
      bindAgentTool(readTool, client, confirm),
      controller.signal,
    );
    await transport.register(
      bindAgentTool(deleteTool, client, confirm),
      controller.signal,
    );

    expect(modelContext.tools.get("read_things")?.annotations).toEqual({
      readOnlyHint: true,
    });
    expect(modelContext.tools.get("delete_thing")?.annotations).toEqual({
      consequentialHint: true,
    });
    expect(await modelContext.call("read_things")).toBe("read");

    controller.abort();
    expect(modelContext.names()).toEqual([]);
  });

  it("passes the registration signal when the caller gives none", async () => {
    // The polyfill calls execute(input) with no options.
    const modelContext = new FakeModelContext();
    const transport = createWebMcpTransport({ find: () => modelContext });
    const controller = new AbortController();
    const execute = vi.fn().mockResolvedValue("ok");
    await transport.register(
      {
        name: "t",
        description: "t",
        inputSchema: { type: "object" },
        readOnly: true,
        destructive: false,
        execute,
      },
      controller.signal,
    );
    await modelContext.tools.get("t")?.execute({});
    expect(execute).toHaveBeenCalledWith({}, controller.signal);
  });
});

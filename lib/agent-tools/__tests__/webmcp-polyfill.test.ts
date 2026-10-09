import { describe, it, expect, afterEach } from "vitest";
import {
  cleanupWebMCPPolyfill,
  initializeWebMCPPolyfill,
} from "@mcp-b/webmcp-polyfill";

import { createWebMcpTransport } from "../webmcp-transport";

// Runs the transport against the real @mcp-b/webmcp-polyfill rather than the
// fake, to catch drift between our reading of the API and the package.

type PolyfillContext = {
  getTools: () => Promise<{ name: string; annotations?: object }[]>;
};

describe("WebMCP transport with @mcp-b/webmcp-polyfill", () => {
  afterEach(() => cleanupWebMCPPolyfill());

  it("registers through the polyfill and unregisters on abort", async () => {
    const transport = createWebMcpTransport({
      loadPolyfill: async () => initializeWebMCPPolyfill(),
    });
    expect(await transport.connect()).toBe(true);

    const modelContext = (
      document as unknown as { modelContext: PolyfillContext }
    ).modelContext;
    const registration = new AbortController();
    await transport.register(
      {
        name: "list_things",
        description: "List things",
        inputSchema: { type: "object", properties: {} },
        readOnly: true,
        destructive: false,
        execute: async () => ["a"],
      },
      registration.signal,
    );

    // consequentialHint is in the draft but not the polyfill; it must not reject.
    await transport.register(
      {
        name: "delete_thing",
        description: "Delete a thing",
        inputSchema: { type: "object", properties: {} },
        readOnly: false,
        destructive: true,
        execute: async () => null,
      },
      registration.signal,
    );

    const tools = await modelContext.getTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      "delete_thing",
      "list_things",
    ]);
    expect(
      tools.find((tool) => tool.name === "list_things")?.annotations,
    ).toMatchObject({ readOnlyHint: true });

    registration.abort();
    expect(await modelContext.getTools()).toEqual([]);
  });
});

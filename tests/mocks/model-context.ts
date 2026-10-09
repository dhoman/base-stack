import { vi } from "vitest";

import type { ModelContextLike } from "@/lib/agent-tools/webmcp-transport";

type RegisteredTool = Parameters<ModelContextLike["registerTool"]>[0];

/**
 * In-memory stand-in for WebMCP's document.modelContext. Follows the draft:
 * registerTool(tool, { signal }) rejects duplicates and aborted signals, and
 * aborting the signal unregisters the tool.
 */
export class FakeModelContext implements ModelContextLike {
  readonly tools = new Map<string, RegisteredTool>();

  registerTool = vi.fn(
    async (
      tool: RegisteredTool,
      options: { signal?: AbortSignal } = {},
    ): Promise<void> => {
      const { signal } = options;
      if (signal?.aborted) {
        throw new DOMException("Registration aborted", "AbortError");
      }
      if (this.tools.has(tool.name)) {
        throw new DOMException(`Duplicate tool: ${tool.name}`, "InvalidStateError");
      }
      this.tools.set(tool.name, tool);
      signal?.addEventListener(
        "abort",
        () => {
          if (this.tools.get(tool.name) === tool) this.tools.delete(tool.name);
        },
        { once: true },
      );
    },
  );

  names(): string[] {
    return [...this.tools.keys()].sort();
  }

  /** Calls a tool the way an agent would. */
  call(
    name: string,
    input: unknown = {},
    signal: AbortSignal = new AbortController().signal,
  ): Promise<unknown> {
    const tool = this.tools.get(name);
    if (!tool) {
      return Promise.reject(new DOMException(`No tool ${name}`, "NotFoundError"));
    }
    return tool.execute(input, { signal });
  }
}

/** Installs a fake as document.modelContext; returns it and a restore function. */
export function installFakeModelContext(): {
  modelContext: FakeModelContext;
  restore: () => void;
} {
  const modelContext = new FakeModelContext();
  Object.defineProperty(document, "modelContext", {
    configurable: true,
    value: modelContext,
  });
  return {
    modelContext,
    restore: () => {
      delete (document as { modelContext?: unknown }).modelContext;
    },
  };
}

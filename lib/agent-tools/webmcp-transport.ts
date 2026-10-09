import type { AgentToolTransport, TransportTool } from "@/lib/agent-tools/transport";

// Transport for the W3C WebMCP API (https://webmachinelearning.github.io/webmcp/).
// The draft is still changing. What this file relies on:
// - The entry point is document.modelContext. Older Chrome builds in the origin
//   trial expose navigator.modelContext instead, so that is the fallback.
// - registerTool(tool, { signal }) registers; aborting the signal unregisters.
//   provideContext, clearContext and unregisterTool are gone.
// - execute(input, { signal }) is called with the parsed input object. The
//   polyfill calls execute(input) without options.
// Where neither entry point exists, the @mcp-b/webmcp-polyfill package
// installs document.modelContext so extensions such as the MCP-B bridge can
// still see the tools.

type ToolAnnotations = {
  readOnlyHint?: boolean;
  consequentialHint?: boolean;
};

type ModelContextTool = {
  name: string;
  title?: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: ToolAnnotations;
  execute: (
    input: unknown,
    options?: { signal?: AbortSignal },
  ) => Promise<unknown>;
};

/** The subset of the WebMCP ModelContext interface this transport uses. */
export type ModelContextLike = {
  registerTool: (
    tool: ModelContextTool,
    options?: { signal?: AbortSignal },
  ) => Promise<void> | void;
};

type WithModelContext = { modelContext?: ModelContextLike };

export function findModelContext(
  doc: Document | undefined = globalThis.document,
  nav: Navigator | undefined = globalThis.navigator,
): ModelContextLike | null {
  return (
    (doc as WithModelContext | undefined)?.modelContext ??
    (nav as WithModelContext | undefined)?.modelContext ??
    null
  );
}

async function loadPolyfill(): Promise<void> {
  const { initializeWebMCPPolyfill } = await import("@mcp-b/webmcp-polyfill");
  // A no-op when the browser already has a native modelContext.
  initializeWebMCPPolyfill();
}

export function createWebMcpTransport(
  options: {
    find?: () => ModelContextLike | null;
    loadPolyfill?: () => Promise<void>;
  } = {},
): AgentToolTransport {
  const find = options.find ?? (() => findModelContext());
  const polyfill = options.loadPolyfill ?? loadPolyfill;

  return {
    id: "webmcp",
    connect: async () => {
      if (find()) {
        return true;
      }
      await polyfill();
      return find() !== null;
    },
    register: async (tool: TransportTool, signal: AbortSignal) => {
      const modelContext = find();
      if (!modelContext) {
        throw new Error("WebMCP is not available; call connect() first");
      }
      const annotations: ToolAnnotations = {};
      if (tool.readOnly) annotations.readOnlyHint = true;
      if (tool.destructive) annotations.consequentialHint = true;

      await modelContext.registerTool(
        {
          name: tool.name,
          title: tool.title,
          description: tool.description,
          inputSchema: tool.inputSchema,
          annotations,
          execute: (input, callOptions) =>
            tool.execute(
              input,
              callOptions?.signal
                ? AbortSignal.any([signal, callOptions.signal])
                : signal,
            ),
        },
        { signal },
      );
    },
  };
}

// A transport exposes agent tools to some kind of agent. Each transport is one
// file implementing AgentToolTransport. Today there is one: webmcp-transport.ts
// (the browser's WebMCP API, or the MCP-B polyfill where the browser lacks it).
//
// Another in-page transport, such as the webmcp.dev widget, would be one more
// file implementing this interface. A server-side MCP endpoint would not use
// this interface, because it has no page to register into. It would reuse the
// AgentTool definitions instead: `prepare(input).run(client)` with a Convex
// client authenticated as the caller.

/** What a transport registers: one tool with its full call path bound in. */
export type TransportTool = {
  name: string;
  title?: string;
  description: string;
  inputSchema: Record<string, unknown>;
  readOnly: boolean;
  destructive: boolean;
  /**
   * Validates the input, asks the user to confirm when the tool is
   * destructive, then runs it. Rejects with an Error the agent can read.
   * `signal` aborts when the agent cancels or the tool is unregistered.
   */
  execute: (input: unknown, signal: AbortSignal) => Promise<unknown>;
};

export interface AgentToolTransport {
  readonly id: string;
  /** Prepares the transport. Resolves false when it cannot expose tools here. */
  connect: () => Promise<boolean>;
  /** Exposes `tool` until `signal` aborts. Rejects if registration fails. */
  register: (tool: TransportTool, signal: AbortSignal) => Promise<void>;
}

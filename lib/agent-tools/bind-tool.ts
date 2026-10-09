import type { AgentTool, AgentToolClient } from "@/lib/agent-tools/registry";
import type { TransportTool } from "@/lib/agent-tools/transport";

export type ConfirmationRequest = {
  tool: AgentTool;
  args: unknown;
  /** Aborts when the agent cancels or the tool is unregistered. */
  signal: AbortSignal;
};

/** Asks the user in the page. Resolves true only if they approve. */
export type ConfirmAgentToolCall = (
  request: ConfirmationRequest,
) => Promise<boolean>;

/**
 * Binds a tool to the user's Convex client and the page's confirmation UI.
 * Destructive tools never run without an explicit approval.
 */
export function bindAgentTool(
  tool: AgentTool,
  client: AgentToolClient,
  confirm: ConfirmAgentToolCall,
): TransportTool {
  return {
    name: tool.name,
    title: tool.title,
    description: tool.description,
    inputSchema: tool.inputSchema,
    readOnly: tool.readOnly,
    destructive: tool.destructive,
    execute: async (input, signal) => {
      const call = tool.prepare(input);
      if (tool.destructive) {
        const approved = await confirm({ tool, args: call.args, signal });
        signal.throwIfAborted();
        if (!approved) {
          throw new Error(`The user declined to run ${tool.name}.`);
        }
      }
      signal.throwIfAborted();
      return call.run(client);
    },
  };
}

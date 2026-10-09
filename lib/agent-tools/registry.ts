import type { ConvexReactClient } from "convex/react";
import { z } from "zod/v4";

import { allows, type Capability } from "@/convex/lib/capabilities";

// Agent tools: app actions an AI agent in the browser can call. A tool is
// defined once here and exposed through a transport (see transport.ts).
//
// Registration is UX, not security. A tool's `run` calls ordinary Convex
// queries and mutations through the signed-in user's client, so Convex auth,
// ownership checks and requireCapability apply exactly as they do for a click.
// Convex cannot tell an agent call from a user click; anything an agent can do
// through a tool, the user's own browser session could already do.

/** Every agent tool also requires this capability. */
export const AGENT_ACCESS_CAPABILITY: Capability = "agent.access";

/** The part of the authenticated Convex client a tool may use. */
export type AgentToolClient = Pick<ConvexReactClient, "query" | "mutation">;

export type AgentToolDefinition<Input extends z.ZodObject> = {
  /** Unique, stable, snake_case. Agents see it. */
  name: string;
  title?: string;
  /** Tells the agent what the tool does and when to use it. */
  description: string;
  /** Validated before `run`; converted to JSON Schema for the agent. */
  input: Input;
  /**
   * Capability needed besides agent.access, or null when the Convex functions
   * behind the tool only check sign-in and ownership. Used to decide whether
   * to register the tool; Convex enforces its own checks regardless.
   */
  capability: Capability | null;
  /** Destructive tools ask the user to confirm in the page before `run`. */
  destructive: boolean;
  /** Hints to the agent that the tool changes nothing. */
  readOnly?: boolean;
  run: (client: AgentToolClient, args: z.output<Input>) => Promise<unknown>;
};

/** A validated call, ready to confirm and run. */
export type PreparedAgentToolCall = {
  args: unknown;
  run: (client: AgentToolClient) => Promise<unknown>;
};

export type AgentTool = {
  name: string;
  title?: string;
  description: string;
  inputSchema: Record<string, unknown>;
  capability: Capability | null;
  destructive: boolean;
  readOnly: boolean;
  /** Validates agent input. Throws AgentToolInputError when it is invalid. */
  prepare: (input: unknown) => PreparedAgentToolCall;
};

export class AgentToolInputError extends Error {
  constructor(toolName: string, detail: string) {
    super(`Invalid input for ${toolName}: ${detail}`);
    this.name = "AgentToolInputError";
  }
}

export function defineAgentTool<Input extends z.ZodObject>(
  definition: AgentToolDefinition<Input>,
): AgentTool {
  const inputSchema = z.toJSONSchema(definition.input, { io: "input" });
  delete inputSchema.$schema;

  return {
    name: definition.name,
    title: definition.title,
    description: definition.description,
    inputSchema,
    capability: definition.capability,
    destructive: definition.destructive,
    readOnly: definition.readOnly ?? false,
    prepare: (input) => {
      const parsed = definition.input.safeParse(input ?? {});
      if (!parsed.success) {
        throw new AgentToolInputError(
          definition.name,
          z.prettifyError(parsed.error),
        );
      }
      const args = parsed.data;
      return { args, run: (client) => definition.run(client, args) };
    },
  };
}

export type AgentToolRegistry = {
  tools: readonly AgentTool[];
  /** Tools to register for a caller: none without agent.access. */
  usableWith: (capabilities: readonly string[]) => AgentTool[];
};

export function createAgentToolRegistry(
  tools: readonly AgentTool[],
): AgentToolRegistry {
  const names = new Set<string>();
  for (const tool of tools) {
    if (names.has(tool.name)) {
      throw new Error(`Duplicate agent tool name: ${tool.name}`);
    }
    names.add(tool.name);
  }

  return {
    tools,
    usableWith: (capabilities) =>
      allows(capabilities, AGENT_ACCESS_CAPABILITY)
        ? tools.filter(
            (tool) =>
              tool.capability === null ||
              allows(capabilities, tool.capability),
          )
        : [],
  };
}

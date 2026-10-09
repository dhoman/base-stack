"use client";

import { AgentToolsProvider } from "@/components/agent-tools-provider";
import { todoAgentTools } from "@/lib/agent-tools/todo-tools";

// App-owned: picks which agent tools this app offers. Server layouts can't pass
// tool functions to a client component, so the registry is chosen here.
export function AppAgentTools({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <AgentToolsProvider registry={todoAgentTools}>{children}</AgentToolsProvider>
  );
}

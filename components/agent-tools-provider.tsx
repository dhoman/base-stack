"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useConvex, useConvexAuth, useQuery } from "convex/react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { api } from "@/convex/_generated/api";
import {
  bindAgentTool,
  type ConfirmAgentToolCall,
  type ConfirmationRequest,
} from "@/lib/agent-tools/bind-tool";
import type { AgentToolRegistry } from "@/lib/agent-tools/registry";
import type { AgentToolTransport } from "@/lib/agent-tools/transport";
import { createWebMcpTransport } from "@/lib/agent-tools/webmcp-transport";

type PendingConfirmation = ConfirmationRequest & {
  id: number;
  resolve: (approved: boolean) => void;
};

interface AgentToolsProviderProps {
  registry: AgentToolRegistry;
  /** Defaults to WebMCP (native, or the polyfill). */
  transport?: AgentToolTransport;
  children?: React.ReactNode;
}

const defaultTransport = createWebMcpTransport();

/**
 * Registers the agent tools the signed-in user can use, and unregisters them
 * when capabilities change or the user signs out.
 *
 * Registration is UX only: it decides which tools an agent is offered. Every
 * tool runs through the user's Convex client, so Convex enforces auth,
 * ownership and requireCapability on each call. Convex cannot tell an agent
 * call from a user click.
 */
export function AgentToolsProvider({
  registry,
  transport = defaultTransport,
  children,
}: AgentToolsProviderProps): React.ReactElement {
  const { isAuthenticated } = useConvexAuth();
  const capabilities = useQuery(
    api.capabilities.getMyCapabilities,
    isAuthenticated ? {} : "skip",
  );
  const convex = useConvex();
  const [pending, setPending] = useState<PendingConfirmation[]>([]);
  const nextId = useRef(0);

  // Re-register only when the set of usable tools changes, not on every
  // capabilities update.
  const usableKey =
    isAuthenticated && capabilities
      ? registry
          .usableWith(capabilities)
          .map((tool) => tool.name)
          .join(",")
      : "";
  const usableTools = useMemo(() => {
    const names = new Set(usableKey.split(","));
    return registry.tools.filter((tool) => names.has(tool.name));
  }, [registry, usableKey]);

  const confirm = useCallback<ConfirmAgentToolCall>(
    (request) =>
      new Promise<boolean>((resolve) => {
        if (request.signal.aborted) {
          resolve(false);
          return;
        }
        const id = nextId.current++;
        let settled = false;
        // Deny, Allow and closing the dialog can all fire; the first one wins.
        const settle = (approved: boolean): void => {
          if (settled) return;
          settled = true;
          request.signal.removeEventListener("abort", onAbort);
          setPending((queue) => queue.filter((entry) => entry.id !== id));
          resolve(approved);
        };
        const onAbort = (): void => settle(false);
        request.signal.addEventListener("abort", onAbort, { once: true });
        setPending((queue) => [...queue, { ...request, id, resolve: settle }]);
      }),
    [],
  );

  useEffect(() => {
    if (usableTools.length === 0) {
      return;
    }
    const registration = new AbortController();
    const { signal } = registration;

    const registerAll = async (): Promise<void> => {
      if (!(await transport.connect()) || signal.aborted) {
        return;
      }
      await Promise.all(
        usableTools.map((tool) =>
          transport
            .register(bindAgentTool(tool, convex, confirm), signal)
            .catch((error: unknown) => {
              // Aborting mid-registration rejects; that is expected.
              if (!signal.aborted) {
                console.error(
                  `Failed to register agent tool ${tool.name} via ${transport.id}`,
                  error,
                );
              }
            }),
        ),
      );
    };
    // connect() rejects if, say, the polyfill chunk fails to load.
    void registerAll().catch((error: unknown) => {
      if (!signal.aborted) {
        console.error(
          `Failed to connect agent tools via ${transport.id}`,
          error,
        );
      }
    });

    return () => registration.abort();
  }, [usableTools, transport, convex, confirm]);

  const current = pending[0];

  return (
    <>
      {children}
      <AlertDialog
        open={current !== undefined}
        onOpenChange={(open) => {
          if (!open) current?.resolve(false);
        }}
      >
        {current && (
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Allow the agent to run &ldquo;
                {current.tool.title ?? current.tool.name}&rdquo;?
              </AlertDialogTitle>
              <AlertDialogDescription>
                {current.tool.description}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <pre className="max-h-48 overflow-auto rounded-md bg-muted p-3 text-xs">
              {JSON.stringify(current.args, null, 2)}
            </pre>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => current.resolve(false)}>
                Deny
              </AlertDialogCancel>
              <AlertDialogAction onClick={() => current.resolve(true)}>
                Allow
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        )}
      </AlertDialog>
    </>
  );
}

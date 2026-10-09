# Agent tools

Agent tools let an AI agent in the user's browser act in the app: list todo
lists, add a todo, mark one done, delete one. Each tool is defined once and
registered with the browser through WebMCP. Browser setup (the Chrome flag, the
inspector extension, the origin trial token) is in [`SETUP.md`](../../SETUP.md#agent-tools-webmcp).

## What protects the data

Read this before adding a tool.

A tool's `run` calls ordinary Convex queries and mutations through the signed-in
user's `ConvexReactClient`. Convex checks auth, ownership and
`requireCapability` on every call, exactly as it does for a click. Convex cannot
tell an agent call from a user click, and nothing here pretends otherwise. An
agent can do whatever the user's own session can do through the tools it is
given.

`AgentToolsProvider` registers a tool only when the user holds `agent.access`
and the tool's `capability`. That is UX. It decides what the agent is offered
and nothing more. If a Convex function needs a check, put it in the function.

Destructive tools ask the user in the page (an AlertDialog) before `run`. If the
user denies, closes the dialog, signs out, or the agent cancels the call, the
tool does not run and the agent gets an error.

## Defining a tool

```ts
import { z } from "zod";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { defineAgentTool } from "@/lib/agent-tools/registry";

export const deleteTodo = defineAgentTool({
  name: "delete_todo",
  title: "Delete todo",
  description: "Permanently delete a todo item. The user is asked to confirm first.",
  input: z.object({ itemId: z.string().describe("Id from list_todo_lists") }),
  capability: "todos.write", // or null if the functions only check ownership
  destructive: true,
  run: (client, args) =>
    client.mutation(api.todos.deleteTodoItem, {
      itemId: args.itemId as Id<"demo_todo_items">,
    }),
});
```

- `input` is a zod object. It becomes the JSON Schema the agent sees, and the
  agent's input is parsed with it before anything runs.
- Write `description` for the agent. Say what the tool does and where its
  arguments come from.
- Return plain JSON-serializable data. WebMCP sends the agent a string.
- Set `readOnly: true` on tools that change nothing.
- `capability` should match what the Convex function enforces. A mismatch only
  changes what is offered, but it confuses people reading the code.

Group tools with `createAgentToolRegistry([...])`, which rejects duplicate
names. The demo registry is `todo-tools.ts`, and `components/app-agent-tools.tsx`
passes it to the provider.

## Putting agent access behind a plan

`agent.access` is a Capability like any other. Base Stack gives it to the
default `member` role in `convex/capabilities.config.ts`.

**This doesn't work yet.** Nothing reads `plans` today. Base Stack has no code
that turns a subscription into a Grant. If you move `agent.access` out of
`member` now, members lose the tools and subscribers never get them. Keep it on
a role until your app writes `agent.access` Grants for active subscriptions,
either through the billing layer once it ships or through code of your own.

Once subscription Grants exist, remove `agent.access` from the role and list it
under a plan:

```ts
roles: {
  owner: ["*"],
  member: ["todos.write"],
  viewer: [],
},
plans: {
  pro_monthly: ["agent.access"],
},
```

With that in place, an active subscription becomes an `agent.access` Grant.
The provider subscribes to `getMyCapabilities`, so tools appear or disappear
when a Grant starts or is revoked. An expiring Grant can lag in the UI until the
next data change (see `convex/CAPABILITIES.md`). Convex enforcement does not lag.

## Files

| File | Owner | Sync (feature `webmcp`) |
| --- | --- | --- |
| `lib/agent-tools/registry.ts` | template | `replace` |
| `lib/agent-tools/bind-tool.ts` | template | `replace` |
| `lib/agent-tools/transport.ts` | template | `replace` |
| `lib/agent-tools/webmcp-transport.ts` | template | `replace` |
| `components/agent-tools-provider.tsx` | template | `replace` |
| `components/webmcp-origin-trial.tsx` | template | `replace` |
| `components/ui/alert-dialog.tsx` | template | `merge-add-only` |
| tests and `tests/mocks/model-context.ts` | template | `replace` |
| `lib/agent-tools/todo-tools.ts` | app | not synced |
| `components/app-agent-tools.tsx` | app | not synced |
| `app/protected/layout.tsx` | app | not synced |

## Setup in a downstream app

Template sync with the `webmcp` feature adds the template files. It does not
change dependencies, app-owned files, or the seeded capabilities config. Do
these yourself:

1. Install the dependencies. Keep the polyfill pinned, since the API is still
   moving.

   ```bash
   npm install --save-exact @mcp-b/webmcp-polyfill@5.1.0
   npm install zod@^4.6.5 @radix-ui/react-alert-dialog@^1.1.23
   ```

2. Add `"agent.access"` to a role in `convex/capabilities.config.ts`. Sync
   never updates that file after seeding it. Don't put it under `plans`
   unless your app already writes subscription Grants. Nothing reads `plans`
   yet, so nobody would get the tools.
3. Write your tools and a client component that passes them to
   `AgentToolsProvider`, like `components/app-agent-tools.tsx`. A server
   layout cannot pass tool functions to a client component directly.
4. Render it, plus `<WebMcpOriginTrial />`, in your authenticated layout.

## How the WebMCP transport works

The WebMCP draft has changed more than once. `provideContext`, `clearContext`
and `unregisterTool` are gone, and the entry point moved from
`navigator.modelContext` to `document.modelContext`. `webmcp-transport.ts`:

- uses `document.modelContext`, then `navigator.modelContext`, then loads
  `@mcp-b/webmcp-polyfill` if neither exists;
- registers with `registerTool(tool, { signal })` and unregisters by aborting
  that signal;
- marks read-only tools with `readOnlyHint` and destructive ones with the
  draft's `consequentialHint`. The polyfill ignores `consequentialHint`.

Another in-page transport, such as the webmcp.dev widget, would be one more
file implementing `AgentToolTransport` in `transport.ts`. A server-side MCP
endpoint would not need that interface. It would reuse the tool definitions
directly, calling `tool.prepare(input).run(client)` with a Convex client
authenticated as the caller. Neither exists yet.

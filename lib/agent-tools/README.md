# Agent tools

Agent tools let an AI agent in the user's browser act in the app: list todo
lists, add a todo, mark one done, delete one. Each tool is defined once and
registered with the browser through WebMCP. Browser setup (the Chrome flag, the
inspector extension, the origin trial token) is under
[Browser setup](#browser-setup) below.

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
import { z } from "zod/v4";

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
  agent's input is parsed with it before anything runs. Import `z` from
  `zod/v4`. The registry uses Zod 4 APIs, and that subpath resolves to Zod 4
  under both `zod@^3.25` and `zod@^4`.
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
   npm install @radix-ui/react-alert-dialog@^1.1.23
   ```

   You also need `zod` at `^3.25.0` or `^4`. Apps already on Zod 3.25 don't
   have to upgrade, since the agent tools import `zod/v4`.

2. Add `"agent.access"` to a role in `convex/capabilities.config.ts`. Sync
   never updates that file after seeding it. Don't put it under `plans`
   unless your app already writes subscription Grants. Nothing reads `plans`
   yet, so nobody would get the tools.
3. Write your tools and a client component that passes them to
   `AgentToolsProvider`, like `components/app-agent-tools.tsx`. A server
   layout cannot pass tool functions to a client component directly.
4. Render it, plus `<WebMcpOriginTrial />`, in your authenticated layout.

## Browser setup

WebMCP is a draft. Chrome ships it behind a flag for local work and as an
origin trial (Chrome 149 to 156) for deployed sites.

### Local development

1. Use Chrome 149 or later.
2. Open `chrome://flags/#enable-webmcp-testing`, set it to **Enabled**, and
   relaunch Chrome.
3. Install the
   [Model Context Tool Inspector](https://chromewebstore.google.com/detail/model-context-tool-inspec/gbpdfapgefenggkahomfgkhfehlcenpd)
   extension.
4. Run the app, sign in as a user with `agent.access`, and open a page that
   renders `AgentToolsProvider`.
5. Open the inspector from the toolbar. It should list your tools. Running a
   destructive tool makes the page ask you to allow it first.

localhost needs no token. In browsers without WebMCP, the
`@mcp-b/webmcp-polyfill` package installs `document.modelContext` so browser
extensions such as the MCP-B bridge can still find the tools.

### Origin trial token (deployed sites)

Visitors' browsers only expose WebMCP on your site if it is enrolled in the
trial.

1. Register your production origin for the
   [WebMCP origin trial](https://developer.chrome.com/origintrials/#/register_trial/4163014905550602241).
   A token works only for the origin it was issued for. Preview deployments
   and other domains need their own.
2. Set `WEBMCP_ORIGIN_TRIAL_TOKEN` to the token as a runtime environment
   variable. It is read per request, so a restart picks it up without a
   rebuild.
3. `components/webmcp-origin-trial.tsx` renders it as
   `<meta http-equiv="origin-trial">`. Check for the tag in the page source.

The trial ends with Chrome 156. Remove the variable when it does.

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

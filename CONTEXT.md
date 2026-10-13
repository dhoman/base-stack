# Base Stack

A template app (Next.js, Clerk, Convex) that also distributes its shared files and agent instructions to downstream apps through template sync.

## Template sync

**Downstream Repo**:
An app repository that receives template sync pull requests from Base Stack (for example Stonks, Eunomia).
_Avoid_: target, child repo, consumer

**Sync Rule**:
One manifest entry naming a source path in Base Stack, its destination in a Downstream Repo, and the Strategy that reconciles them.
_Avoid_: mapping, sync entry

**Strategy**:
How a Sync Rule reconciles template content with what the Downstream Repo already has (replace, merge, add-only, and so on).
_Avoid_: mode, sync type

**Sync Profile**:
The set of Sync Rules a Downstream Repo is eligible for: `base-stack` for full apps, `agents-only` for repos that take only shared agent policy.
_Avoid_: "profile" on its own, which means a user Profile

**Feature**:
An optional part of the template a Downstream Repo opts into, such as `billing-stripe` or `webmcp`. A Sync Rule that names Features applies only to repos in its Sync Profile that have at least one of them. A rule that names no Features applies to every repo in its profile.
Inside a shared file, a rule with `featureBlocks` keeps lines between `// feature:<name>:start` and `// feature:<name>:end` only for repos with that Feature, so `convex/http.ts` carries the Stripe route only to billing apps.
A Feature decides which files a repo receives at sync time. It is not a Capability, which app code checks at runtime for one Subject. The `billing-stripe` Feature brings in billing code, and that code adds Grants. It never shows up in a capability check.
_Avoid_: flag, add-on, module, capability

**Sync Plan**:
The complete set of file changes a sync would make to one Downstream Repo, computed before anything is written. A sync applies the whole plan or none of it.
_Avoid_: diff, changeset

**Agent Policy**:
The shared agent instructions and pinned workflow skills Base Stack owns and distributes; app-owned instructions sit outside it.

**Managed Block**:
A marked section of `AGENTS.md` or `CLAUDE.md` whose content belongs to Agent Policy and must not be edited downstream.
_Avoid_: generated section

## App

**Profile**:
The app's record of a Clerk user, kept in step with Clerk by webhook.
_Avoid_: user record, account

**Todo List** / **Todo Item**:
The demo domain: a user-owned list and the ordered items inside it.

## Capabilities

**Subject**:
Whoever capabilities are resolved for: a user or (later) an org, identified by `subject_type` and `subject_id`. Always derived from the verified identity, never from client input.
_Avoid_: principal, actor, account

**Capability**:
Permission to do one thing, written `domain.action` (for example `todos.write`). The only thing app code checks.
_Avoid_: permission, feature flag, scope

**Role**:
A named set of Capabilities defined in `convex/capabilities.config.ts`. `owner` holds `*`. A Subject with no assigned Role gets the default Role.
_Avoid_: group, tier

**Grant**:
A row giving one Subject one Capability from a source (role, subscription, purchase, coupon, manual), active until it expires or is revoked. Billing adds Grants; it never adds checks.
_Avoid_: entitlement (on its own), license

## Billing

**Plan**:
A Stripe price `lookup_key` listed in `plans` in `convex/capabilities.config.ts`, with the Capabilities it grants. Stripe holds the price and product. The config holds only this mapping. A recurring price is a subscription Plan, a one-time price a purchasable item.
_Avoid_: tier, product, price ID, SKU

**Billing Customer**:
The Stripe customer that pays for one Subject, linked in `billing_customers`. Created on the Subject's first checkout. Stripe events find their Subject through it.
_Avoid_: account, Stripe user

**Purchase**:
A paid one-time Checkout Session, recorded once in `purchases`. It grants its Plan's Capabilities with no expiry and runs the app's `onPurchaseCompleted` hook. Carts, inventory and fulfilment are the app's, not the Purchase's.
_Avoid_: order, transaction, payment

## Agent tools

**Agent Tool**:
An app action an AI agent in the user's browser can call, defined once with `defineAgentTool` (name, description, input schema, Capability, whether it is destructive, and `run`). `run` calls the app's existing Convex functions through the signed-in user's client, so Convex applies the same auth and Capability checks as for a click. Convex cannot tell the two apart. The page registers a tool only when the user holds `agent.access` and the tool's Capability, but that only decides what the agent is offered. Convex is the real gate. A destructive tool runs only after the user allows it in the page.
_Avoid_: action, command, skill, MCP server

**Transport**:
How Agent Tools reach an agent. Today the only one is WebMCP: the browser's `document.modelContext`, or the `@mcp-b/webmcp-polyfill` package where the browser lacks it.
_Avoid_: adapter (on its own), bridge

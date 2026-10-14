# Capabilities

App code asks one question: can this subject do X? Roles and grants answer it.
Billing and agent tooling are optional layers that add grants. They never get a
separate check, so a feature gated on `todos.write` works the same whether the
capability came from a role, a Stripe subscription, or a manual grant.

## Terms

- A **Subject** is who capabilities belong to: `{ subject_type: "user" | "org", subject_id }`.
  Today it is always the signed-in Clerk user. `getSubject(ctx)` is the only
  place a subject is derived, and it never reads one from function arguments.
- A **Capability** is a `"domain.action"` string, such as `todos.write` or `agent.access`.
- A **Role** is a named set of capabilities in `convex/capabilities.config.ts`.
  `"*"` grants everything and is meant for `owner`.
- A **Grant** is a row in `entitlement_grants` that gives one subject one
  capability, with a `source`, an optional `expires_at`, and an optional `revoked_at`.

A subject's capabilities are the union of its roles' capabilities and its active
grants. A subject with no role assignment gets `defaultRole`, so existing users
need no backfill. Expiry is checked when capabilities are read; there is no cron.

## Files

| File | Owner | Sync |
| --- | --- | --- |
| `convex/lib/capabilities.ts` | template | `replace` |
| `convex/lib/capabilityTables.ts` | template | `replace` |
| `convex/capabilities.ts` | template | `replace` |
| `lib/use-capability.ts` | template | `replace` |
| `convex/CAPABILITIES.md` | template | `replace` |
| `convex/capabilities.config.ts` | app | `merge-add-only`, seeded once |
| `convex/schema.ts` | app | not synced |

## Setup in a downstream app

Template sync adds the files above. Two edits are yours, because sync does not
touch `schema.ts` and skips `users.ts` once you have changed it.

1. Add the tables to `convex/schema.ts`:

   ```ts
   import { capabilityTables } from "./lib/capabilityTables";

   export default defineSchema({
     ...capabilityTables,
     // your tables
   });
   ```

2. If your `convex/users.ts` differs from Base Stack's, call `ensureOwnerRole`
   in the Clerk webhook upsert:

   ```ts
   import { ensureOwnerRole } from "./lib/capabilities";

   // inside upsertFromClerk's handler
   await ensureOwnerRole(ctx, args.clerkUserId);
   ```

Then edit `convex/capabilities.config.ts` for your app's roles.

## Enforcing in Convex

```ts
import { requireCapability } from "./lib/capabilities";

export const createTodoList = mutation({
  args: { title: v.string() },
  handler: async (ctx, args) => {
    await requireCapability(ctx, "todos.write");
    // ...
  },
});
```

`requireCapability` fails closed. It throws `ConvexError({ code: "UNAUTHENTICATED" })`
with no identity, and `ConvexError({ code: "FORBIDDEN", capability })` when no
role or active grant covers the capability. `hasCapability(ctx, cap)` returns a
boolean, and `listCapabilities(ctx)` returns the caller's resolved list.

Capabilities say what a subject may do. They do not replace ownership checks:
`createTodoItem` still verifies that the caller owns the list.

## Checking in the UI

```tsx
const canWrite = useCapability("todos.write"); // undefined while loading
```

This only hides or disables UI. The Convex function enforces access regardless.
A grant that expires does not by itself refresh a live `getMyCapabilities`
subscription, so the UI can lag until the next data change. Enforcement does
not lag, because every mutation resolves capabilities again.

## Owner bootstrap

Grant or revoke a role from the CLI (add `--prod` for production):

```bash
npx convex run capabilities:grantRole '{"subjectId": "user_123", "role": "owner"}'
npx convex run capabilities:revokeRole '{"subjectId": "user_123", "role": "owner"}'
```

Or list Clerk user IDs on the Convex deployment, and the Clerk webhook assigns
`owner` on the next `user.created` or `user.updated` event:

```bash
npx convex env set OWNER_CLERK_USER_IDS user_123,user_456
```

Removing an ID from the variable does not revoke the role. Use `revokeRole`.

## Plans

`plans` in the config maps a Stripe price `lookup_key` to capabilities. The
optional Stripe billing adapter (`billing-stripe` Feature) reads it and writes
`entitlement_grants` rows with `source: "subscription"` or `"purchase"` and
the subscription or Checkout Session ID in `source_ref`. Without the adapter
nothing reads `plans`. Before moving a capability such as `agent.access` from a
role to a plan, make sure billing is set up, or nobody will have it.

Apps with the `billing-stripe` feature receive the adapter and its setup guide,
`convex/BILLING.md`. To add it to an app that lacks them, list `billing-stripe`
in that app's `features` in Base Stack's `.template-sync/downstream-repos.json`;
the next sync adds both.

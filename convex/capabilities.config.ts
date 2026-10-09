import type { CapabilitiesConfig } from "./lib/capabilities";

// App-owned capability policy. Seeded once by template sync (add-only) and never
// overwritten downstream. Capability strings are "domain.action".
//
// This file is also bundled into the browser by useCapability, so keep it to
// policy only: no secrets.

export const capabilitiesConfig = {
  roles: {
    // "*" grants every capability. Assign with capabilities:grantRole or
    // OWNER_CLERK_USER_IDS on the Convex deployment.
    owner: ["*"],
    // agent.access lets the in-page agent tools register (lib/agent-tools).
    // Keep it on a role until something writes subscription grants: nothing
    // reads `plans` yet, so moving it there gives the tools to no one.
    member: ["todos.write", "agent.access"],
    // Read-only: can see existing lists but not create new ones.
    viewer: [],
  },
  // Authenticated users with no role assignment get this role, so existing
  // users need no backfill. Set to null to grant nothing by default.
  defaultRole: "member",
  // Stripe price lookup_key -> capabilities. Filled by the billing layer.
  // Not read yet. Example once billing grants exist:
  // plans: { pro_monthly: ["agent.access"] },
  plans: {},
} satisfies CapabilitiesConfig;

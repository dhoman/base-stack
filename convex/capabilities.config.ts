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
    member: ["todos.write"],
    // Read-only: can see existing lists but not create new ones.
    viewer: [],
  },
  // Authenticated users with no role assignment get this role, so existing
  // users need no backfill. Set to null to grant nothing by default.
  defaultRole: "member",
  // Stripe price lookup_key -> capabilities. Filled by the billing layer.
  plans: {},
} satisfies CapabilitiesConfig;

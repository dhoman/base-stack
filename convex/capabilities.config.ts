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
    // To sell it instead, move it from here into a plan below.
    member: ["todos.write", "agent.access"],
    // Read-only: can see existing lists but not create new ones.
    viewer: [],
  },
  // Authenticated users with no role assignment get this role, so existing
  // users need no backfill. Set to null to grant nothing by default.
  defaultRole: "member",
  // Stripe price lookup_key -> capabilities, read by the optional Stripe
  // billing adapter (see "Plans" in convex/CAPABILITIES.md). A subscription
  // price grants its capabilities while the subscription is active; a one-time
  // price grants them permanently on purchase. Prices, names and amounts come from Stripe;
  // only lookup_keys listed here appear on /pricing or can be bought.
  plans: {
    pro_monthly: ["pro.access"],
    pro_yearly: ["pro.access"],
    export_pack: ["todos.export"],
  },
} satisfies CapabilitiesConfig;

import { ConvexError } from "convex/values";

import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { capabilitiesConfig } from "../capabilities.config";
import { getIdentity } from "./auth";

// Capabilities core: app code asks "can this subject do X?" and nothing else.
// Roles and entitlement grants are the only ways a capability is granted;
// billing and agent tooling add grants, they never bypass these helpers.
// Template-owned (`replace` sync). App policy lives in convex/capabilities.config.ts.

export type SubjectType = "user" | "org";

/** Whoever capabilities are resolved for. Today always the signed-in user. */
export type Subject = { subject_type: SubjectType; subject_id: string };

/** "domain.action", e.g. "todos.write". */
export type Capability = `${string}.${string}`;

/** Role names are app-defined keys of `capabilitiesConfig.roles`. */
export type Role = string;

export type Grant = Pick<
  Doc<"entitlement_grants">,
  "capability" | "expires_at" | "revoked_at"
>;

export type CapabilitiesConfig = {
  /** Role -> capabilities. "*" grants every capability. */
  roles: Record<Role, readonly (Capability | "*")[]>;
  /** Role for authenticated subjects with no role assignment; null for none. */
  defaultRole: Role | null;
  /** Stripe price lookup_key -> capabilities. Filled by the billing layer. */
  plans: Record<string, readonly Capability[]>;
};

export const WILDCARD = "*";
export const OWNER_ROLE: Role = "owner";
export const OWNER_ENV_VAR = "OWNER_CLERK_USER_IDS";

type Ctx = QueryCtx | MutationCtx;

// Read bounds. A subject holds at most one assignment per configured role, and
// billing revokes grants when their source ends, so unrevoked grants stay few.
// Exceeding a bound throws instead of truncating, so a capability is never
// silently dropped from the result.
export const MAX_ROLE_ASSIGNMENTS = 50;
export const MAX_ACTIVE_GRANTS = 200;

/**
 * The single place a Subject is derived. Never accept a subject from the
 * client. Moving to per-org billing means changing only this function.
 */
export async function getSubject(
  ctx: Pick<Ctx, "auth">,
): Promise<Subject | null> {
  const identity = await getIdentity(ctx);
  if (!identity) {
    return null;
  }
  return { subject_type: "user", subject_id: identity.subject };
}

export function isGrantActive(grant: Grant, now: number): boolean {
  if (grant.revoked_at !== null) {
    return false;
  }
  if (grant.expires_at === null) {
    return true;
  }
  // An unparseable expiry yields NaN, which is never > now: fail closed.
  return Date.parse(grant.expires_at) > now;
}

/**
 * A role's capabilities, or undefined for a role the config does not define.
 * Own properties only, so inherited names like "toString" are unknown roles.
 */
export function roleCapabilities(
  config: CapabilitiesConfig,
  role: Role,
): readonly (Capability | "*")[] | undefined {
  return Object.prototype.hasOwnProperty.call(config.roles, role)
    ? config.roles[role]
    : undefined;
}

/** Pure resolution: role capabilities plus active grants, sorted and unique. */
export function resolveCapabilities(input: {
  roles: readonly Role[];
  grants: readonly Grant[];
  config: CapabilitiesConfig;
  now: number;
}): string[] {
  const { config, now } = input;
  const roles =
    input.roles.length > 0
      ? input.roles
      : config.defaultRole !== null
        ? [config.defaultRole]
        : [];

  const capabilities = new Set<string>();
  for (const role of roles) {
    // Unknown roles grant nothing.
    for (const capability of roleCapabilities(config, role) ?? []) {
      capabilities.add(capability);
    }
  }
  for (const grant of input.grants) {
    if (isGrantActive(grant, now)) {
      capabilities.add(grant.capability);
    }
  }
  return [...capabilities].sort();
}

/** True if a resolved capability list allows `capability`. Safe on the client. */
export function allows(
  capabilities: readonly string[],
  capability: Capability,
): boolean {
  return (
    capabilities.includes(WILDCARD) || capabilities.includes(capability)
  );
}

export async function listRolesForSubject(
  ctx: Pick<Ctx, "db">,
  subject: Subject,
): Promise<Role[]> {
  const assignments = await ctx.db
    .query("role_assignments")
    .withIndex("by_subject_type_and_subject_id_and_role", (q) =>
      q
        .eq("subject_type", subject.subject_type)
        .eq("subject_id", subject.subject_id),
    )
    .take(MAX_ROLE_ASSIGNMENTS + 1);
  if (assignments.length > MAX_ROLE_ASSIGNMENTS) {
    throw new Error(
      `Subject ${subject.subject_type}:${subject.subject_id} has more than ${MAX_ROLE_ASSIGNMENTS} role assignments`,
    );
  }
  return assignments.map((assignment) => assignment.role);
}

export async function listCapabilitiesForSubject(
  ctx: Pick<Ctx, "db">,
  subject: Subject,
  config: CapabilitiesConfig = capabilitiesConfig,
): Promise<string[]> {
  const roles = await listRolesForSubject(ctx, subject);
  const grants = await ctx.db
    .query("entitlement_grants")
    .withIndex("by_subject_type_and_subject_id_and_revoked_at", (q) =>
      q
        .eq("subject_type", subject.subject_type)
        .eq("subject_id", subject.subject_id)
        .eq("revoked_at", null),
    )
    .take(MAX_ACTIVE_GRANTS + 1);
  if (grants.length > MAX_ACTIVE_GRANTS) {
    // Expired grants are filtered after reading, so whatever writes grants
    // must revoke ones that will never apply again to stay under this bound.
    throw new Error(
      `Subject ${subject.subject_type}:${subject.subject_id} has more than ${MAX_ACTIVE_GRANTS} unrevoked grants`,
    );
  }
  return resolveCapabilities({ roles, grants, config, now: Date.now() });
}

/** The caller's capabilities; empty when unauthenticated. */
export async function listCapabilities(ctx: Ctx): Promise<string[]> {
  const subject = await getSubject(ctx);
  if (!subject) {
    return [];
  }
  return listCapabilitiesForSubject(ctx, subject);
}

export async function hasCapability(
  ctx: Ctx,
  capability: Capability,
): Promise<boolean> {
  return allows(await listCapabilities(ctx), capability);
}

/**
 * Throws unless the caller holds `capability`. Fails closed: no identity,
 * no matching role or grant, or an expired/revoked grant all deny.
 */
export async function requireCapability(
  ctx: Ctx,
  capability: Capability,
): Promise<Subject> {
  const subject = await getSubject(ctx);
  if (!subject) {
    throw new ConvexError({ code: "UNAUTHENTICATED" });
  }
  const capabilities = await listCapabilitiesForSubject(ctx, subject);
  if (!allows(capabilities, capability)) {
    throw new ConvexError({ code: "FORBIDDEN", capability });
  }
  return subject;
}

/** Idempotently assign a role defined in the config. */
export async function assignRole(
  ctx: MutationCtx,
  subject: Subject,
  role: Role,
  grantedBy: string,
): Promise<void> {
  if (roleCapabilities(capabilitiesConfig, role) === undefined) {
    throw new Error(`Unknown role "${role}" (see convex/capabilities.config.ts)`);
  }
  const existing = await ctx.db
    .query("role_assignments")
    .withIndex("by_subject_type_and_subject_id_and_role", (q) =>
      q
        .eq("subject_type", subject.subject_type)
        .eq("subject_id", subject.subject_id)
        .eq("role", role),
    )
    .first();
  if (existing) {
    return;
  }
  await ctx.db.insert("role_assignments", {
    ...subject,
    role,
    granted_by: grantedBy,
    created_at: new Date().toISOString(),
  });
}

/** Remove a role assignment. Returns false if the subject did not have it. */
export async function unassignRole(
  ctx: MutationCtx,
  subject: Subject,
  role: Role,
): Promise<boolean> {
  const existing = await ctx.db
    .query("role_assignments")
    .withIndex("by_subject_type_and_subject_id_and_role", (q) =>
      q
        .eq("subject_type", subject.subject_type)
        .eq("subject_id", subject.subject_id)
        .eq("role", role),
    )
    .collect();
  for (const assignment of existing) {
    await ctx.db.delete(assignment._id);
  }
  return existing.length > 0;
}

/** Clerk user IDs listed in the OWNER_CLERK_USER_IDS deployment env var. */
export function ownerClerkUserIds(): string[] {
  return (process.env[OWNER_ENV_VAR] ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id.length > 0);
}

/**
 * Assign the owner role if the user is listed in OWNER_CLERK_USER_IDS. Called
 * from the Clerk webhook upsert. Removing an ID from the env var does not
 * revoke the role; use capabilities:revokeRole for that.
 */
export async function ensureOwnerRole(
  ctx: MutationCtx,
  clerkUserId: string,
): Promise<void> {
  if (!ownerClerkUserIds().includes(clerkUserId)) {
    return;
  }
  await assignRole(
    ctx,
    { subject_type: "user", subject_id: clerkUserId },
    OWNER_ROLE,
    `env:${OWNER_ENV_VAR}`,
  );
}

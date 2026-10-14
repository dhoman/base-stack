import type { Auth, UserIdentity } from "convex/server";

import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

// Shared auth core, synced to every app. Identity always comes from the
// verified Clerk JWT; never accept a user ID from the client as the caller.
// What a caller may do is decided by capabilities (lib/capabilities.ts), not
// here, so this file stays the same in every app.

type AuthCtx = { auth: Auth };
type DbCtx = QueryCtx | MutationCtx;

/**
 * The caller's verified identity, or null when signed out. Use this only where
 * "signed out" is a valid answer; otherwise use requireIdentity.
 */
export async function getIdentity(ctx: AuthCtx): Promise<UserIdentity | null> {
  return ctx.auth.getUserIdentity();
}

export async function requireIdentity(ctx: AuthCtx): Promise<UserIdentity> {
  const identity = await getIdentity(ctx);
  if (identity === null) {
    throw new Error("Not authenticated");
  }
  return identity;
}

function profileByClerkUserId(
  ctx: DbCtx,
  clerkUserId: string,
): Promise<Doc<"profiles"> | null> {
  return ctx.db
    .query("profiles")
    .withIndex("by_clerk_user_id", (q) => q.eq("clerk_user_id", clerkUserId))
    .first();
}

/**
 * The caller's profile row, or null when signed out or before the Clerk
 * webhook has created it. Requires the app schema's profiles table to keep its
 * by_clerk_user_id index.
 */
export async function getProfile(ctx: DbCtx): Promise<Doc<"profiles"> | null> {
  const identity = await getIdentity(ctx);
  if (identity === null) {
    return null;
  }
  return profileByClerkUserId(ctx, identity.subject);
}

export async function requireProfile(ctx: DbCtx): Promise<Doc<"profiles">> {
  const identity = await requireIdentity(ctx);
  const profile = await profileByClerkUserId(ctx, identity.subject);
  if (profile === null) {
    throw new Error("Profile not found");
  }
  return profile;
}

// Constant-time string comparison: iterates over the longer of the two
// strings and folds every difference (including length) into one accumulator,
// so timing does not reveal how long a matching prefix is. Convex's default
// runtime is a V8 isolate without Node's crypto.timingSafeEqual.
function timingSafeEqualStrings(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/**
 * For machine callers (background jobs, webhooks from your own services) that
 * have no user identity and pass a shared secret instead. Set it with:
 *   npx convex env set SERVICE_API_KEY <random-secret>
 * and give the callers the same value. Apps without machine callers can leave
 * it unset. The variable is read per call, never at module load, so an unset
 * key only rejects these calls; deploys and other functions are unaffected.
 */
export function requireServiceKey(serviceKey: string): void {
  const expected = process.env.SERVICE_API_KEY;
  if (!expected || !timingSafeEqualStrings(serviceKey, expected)) {
    throw new Error("Invalid service key");
  }
}

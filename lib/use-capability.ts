"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { allows, type Capability } from "@/convex/lib/capabilities";

/**
 * Whether the signed-in user holds `capability`: undefined while loading.
 * Cosmetic only, for hiding or disabling UI. Convex functions enforce access
 * with requireCapability regardless of what this returns.
 */
export function useCapability(capability: Capability): boolean | undefined {
  const capabilities = useQuery(api.capabilities.getMyCapabilities);
  return capabilities === undefined
    ? undefined
    : allows(capabilities, capability);
}

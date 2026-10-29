"use client";

import { ReactNode } from "react";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { useAuth } from "@clerk/nextjs";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;

// Without a URL, render the app without Convex so pages that don't read data,
// such as sign-in, still work in local dev. The Dockerfile fails a production
// build that lacks the URL, so this only affects an incomplete .env.local.
const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;

if (!convex) {
  console.warn(
    "Missing NEXT_PUBLIC_CONVEX_URL. Pages that use Convex won't work until you set it in .env.local (e.g. https://<deployment>.convex.cloud).",
  );
}

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  if (!convex) {
    return <>{children}</>;
  }

  return (
    <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
      {children}
    </ConvexProviderWithClerk>
  );
}

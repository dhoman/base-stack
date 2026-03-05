import { ConvexHttpClient } from "convex/browser";

export function createConvexClient() {
  const url = process.env.CONVEX_URL ?? process.env.NEXT_PUBLIC_CONVEX_URL;

  if (!url) {
    throw new Error(
      "Missing Convex URL. Set CONVEX_URL (server) and NEXT_PUBLIC_CONVEX_URL (client build env).",
    );
  }

  return new ConvexHttpClient(url);
}

import { createClient, SupabaseClient } from "@supabase/supabase-js";

/**
 * Creates a Supabase client with a custom JWT token for authentication.
 * This enables Row Level Security (RLS) policies to be enforced based on
 * the Clerk user ID in the JWT's `sub` claim.
 *
 * @param token - The Clerk JWT token (from getToken({ template: "supabase" }))
 * @returns A Supabase client configured with the JWT for RLS enforcement
 */
export function createClientWithToken(token: string): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    }
  );
}

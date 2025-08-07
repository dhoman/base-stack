import { AuthenticateWithRedirectCallback } from "@clerk/nextjs";

// Force dynamic rendering to avoid Clerk validation during build
export const dynamic = 'force-dynamic';

export default function SSOCallback() {
  return <AuthenticateWithRedirectCallback />;
}
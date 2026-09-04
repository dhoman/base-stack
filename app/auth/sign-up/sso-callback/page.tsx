import { AuthenticateWithRedirectCallback } from "@clerk/nextjs";

// Force dynamic rendering to avoid Clerk validation during build
export const dynamic = "force-dynamic";

export default function SSOCallback(): React.JSX.Element {
  return (
    <>
      {/* Mount point for Clerk's Smart CAPTCHA during OAuth sign-up transfer */}
      <div id="clerk-captcha" />
      <AuthenticateWithRedirectCallback />
    </>
  );
}

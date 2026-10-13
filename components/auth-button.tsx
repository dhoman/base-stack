"use client";

import Link from "next/link";
import { Button } from "./ui/button";
import { useUser, SignOutButton } from "@clerk/nextjs";

const HAS_CLERK = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

function AuthButtonWithClerk() {
  const { isSignedIn, user } = useUser();

  return isSignedIn ? (
    <div className="flex items-center gap-4">
      <span>Hey, {user?.firstName || user?.emailAddresses[0]?.emailAddress}!</span>
      <Button asChild size="sm" variant="outline">
        <Link href="/protected">My Tasks</Link>
      </Button>
      <Button asChild size="sm" variant="outline">
        <Link href="/protected/billing">Billing</Link>
      </Button>
      <SignOutButton>
        <Button size="sm" variant="default">
          Sign out
        </Button>
      </SignOutButton>
    </div>
  ) : (
    <div className="flex gap-2">
      <Button asChild size="sm" variant="outline">
        <Link href="/auth/login">Sign in</Link>
      </Button>
      <Button asChild size="sm" variant="default">
        <Link href="/auth/sign-up">Sign up</Link>
      </Button>
    </div>
  );
}

function AuthButtonFallback() {
  return (
    <div className="flex gap-2">
      <Button asChild size="sm" variant="outline">
        <Link href="/auth/login">Sign in</Link>
      </Button>
      <Button asChild size="sm" variant="default">
        <Link href="/auth/sign-up">Sign up</Link>
      </Button>
    </div>
  );
}

export function AuthButton() {
  if (!HAS_CLERK) {
    return <AuthButtonFallback />;
  }

  return <AuthButtonWithClerk />;
}

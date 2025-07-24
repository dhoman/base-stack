"use client";

import Link from "next/link";
import { Button } from "./ui/button";
import { useUser, SignOutButton } from "@clerk/nextjs";

export function AuthButton() {
  const { isSignedIn, user } = useUser();

  return isSignedIn ? (
    <div className="flex items-center gap-4">
      <span>Hey, {user?.firstName || user?.emailAddresses[0]?.emailAddress}!</span>
      <Button asChild size="sm" variant={"outline"}>
        <Link href="/protected">My Account</Link>
      </Button>
      <SignOutButton>
        <Button size="sm" variant={"default"}>
          Sign out
        </Button>
      </SignOutButton>
    </div>
  ) : (
    <div className="flex gap-2">
      <Button asChild size="sm" variant={"outline"}>
        <Link href="/auth/login">Sign in</Link>
      </Button>
      <Button asChild size="sm" variant={"default"}>
        <Link href="/auth/sign-up">Sign up</Link>
      </Button>
    </div>
  );
}

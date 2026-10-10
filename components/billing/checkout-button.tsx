"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { useAction } from "convex/react";
import { ConvexError } from "convex/values";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";

// RootLayout mounts ClerkProvider and ConvexClientProvider only when Clerk is
// configured, and the hooks below throw without them.
const HAS_CLERK = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

interface CheckoutButtonProps {
  lookupKey: string;
  label: string;
}

function SignInToBuy(): React.ReactElement {
  return (
    <Button asChild className="w-full">
      <Link href="/auth/login?redirect_url=%2Fpricing">Sign in to buy</Link>
    </Button>
  );
}

function CheckoutButtonWithClerk({
  lookupKey,
  label,
}: CheckoutButtonProps): React.ReactElement {
  const { isSignedIn } = useAuth();
  const createCheckout = useAction(api.billing.createCheckout);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isSignedIn) {
    return <SignInToBuy />;
  }

  async function startCheckout(): Promise<void> {
    setPending(true);
    setError(null);
    try {
      const { url } = await createCheckout({ lookupKey });
      window.location.assign(url);
    } catch (err) {
      console.error("Checkout failed", err);
      setError(
        err instanceof ConvexError
          ? `Checkout is unavailable (${String(err.data?.code ?? "error")}).`
          : "Could not start checkout. Try again.",
      );
      setPending(false);
    }
  }

  return (
    <div className="w-full space-y-2">
      <Button className="w-full" onClick={startCheckout} disabled={pending}>
        {pending ? "Redirecting…" : label}
      </Button>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

/** Starts Stripe Checkout for one plan. Signed-out visitors sign in first. */
export function CheckoutButton(props: CheckoutButtonProps): React.ReactElement {
  if (!HAS_CLERK) {
    return <SignInToBuy />;
  }
  return <CheckoutButtonWithClerk {...props} />;
}

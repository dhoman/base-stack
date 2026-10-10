"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { useAction } from "convex/react";
import { ConvexError } from "convex/values";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";

interface CheckoutButtonProps {
  lookupKey: string;
  label: string;
}

/** Starts Stripe Checkout for one plan. Signed-out visitors sign in first. */
export function CheckoutButton({
  lookupKey,
  label,
}: CheckoutButtonProps): React.ReactElement {
  const { isSignedIn } = useAuth();
  const createCheckout = useAction(api.billing.createCheckout);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isSignedIn) {
    return (
      <Button asChild className="w-full">
        <Link href="/auth/login?redirect_url=%2Fpricing">Sign in to buy</Link>
      </Button>
    );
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

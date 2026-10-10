"use client";

import { useState } from "react";
import Link from "next/link";
import { useAction, useQuery } from "convex/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatAmount, formatDate } from "@/components/billing/format";
import { api } from "@/convex/_generated/api";

/** The signed-in subject's subscriptions, purchases and capabilities. */
export function BillingSection(): React.ReactElement {
  const billing = useQuery(api.billing.getMyBilling);
  const capabilities = useQuery(api.capabilities.getMyCapabilities);
  const createPortalSession = useAction(api.billing.createPortalSession);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openPortal(): Promise<void> {
    setPending(true);
    setError(null);
    try {
      const { url } = await createPortalSession({});
      window.location.assign(url);
    } catch (err) {
      console.error("Billing portal failed", err);
      setError("Could not open the billing portal. Try again.");
      setPending(false);
    }
  }

  if (billing === undefined) {
    return <p className="text-muted-foreground">Loading billing…</p>;
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div className="space-y-1.5">
            <CardTitle>Subscriptions</CardTitle>
            <CardDescription>
              Change plan, update your card or cancel in the Stripe billing
              portal.
            </CardDescription>
          </div>
          {billing?.hasCustomer ? (
            <Button variant="outline" onClick={openPortal} disabled={pending}>
              {pending ? "Opening…" : "Manage billing"}
            </Button>
          ) : (
            <Button asChild>
              <Link href="/pricing">See plans</Link>
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-3">
          {error && <p className="text-sm text-destructive">{error}</p>}
          {billing?.subscriptions.length ? (
            billing.subscriptions.map((subscription) => (
              <div
                key={subscription.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        subscription.status === "active"
                          ? "default"
                          : "secondary"
                      }
                    >
                      {subscription.status}
                    </Badge>
                    <span className="text-sm text-muted-foreground">
                      {subscription.cancelAtPeriodEnd ? "Ends" : "Renews"}{" "}
                      {formatDate(subscription.currentPeriodEnd)}
                    </span>
                  </div>
                  <p className="font-mono text-xs text-muted-foreground">
                    {subscription.id}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1">
                  {subscription.capabilities.map((capability) => (
                    <Badge key={capability} variant="outline">
                      {capability}
                    </Badge>
                  ))}
                </div>
              </div>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">No subscriptions.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Purchases</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {billing?.purchases.length ? (
            billing.purchases.map((purchase) => (
              <div
                key={purchase.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
              >
                <span>{purchase.lookupKeys.join(", ") || "Purchase"}</span>
                <span className="text-muted-foreground">
                  {formatAmount(purchase.amountTotal, purchase.currency)} ·{" "}
                  {formatDate(purchase.createdAt)}
                </span>
              </div>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">No purchases.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Your capabilities</CardTitle>
          <CardDescription>
            Everything your roles and active grants allow, including billing.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {(capabilities ?? []).map((capability) => (
            <Badge key={capability} variant="secondary">
              {capability}
            </Badge>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

import { fetchAction } from "convex/nextjs";
import { AppLayout } from "@/components/app-layout";
import { PricingPlans } from "@/components/billing/pricing-plans";
import { api } from "@/convex/_generated/api";
import type { Plan } from "@/convex/billing";

// Plans come from `plans` in convex/capabilities.config.ts, priced from Stripe.
export const dynamic = "force-dynamic";

async function loadPlans(): Promise<Plan[] | null> {
  try {
    return await fetchAction(api.billing.listPlans, {});
  } catch (err) {
    console.error("Could not load plans from Stripe", err);
    return null;
  }
}

export default async function PricingPage(): Promise<React.ReactElement> {
  const plans = await loadPlans();
  return (
    <AppLayout>
      <div className="w-full max-w-6xl mx-auto p-6">
        <div className="mb-10 text-center">
          <h1 className="text-4xl font-bold mb-2">Pricing</h1>
          <p className="text-muted-foreground">
            Have a promotion code? Enter it at checkout.
          </p>
        </div>
        {plans === null ? (
          <p className="text-center text-destructive">
            Pricing is unavailable right now.
          </p>
        ) : (
          <PricingPlans plans={plans} />
        )}
      </div>
    </AppLayout>
  );
}

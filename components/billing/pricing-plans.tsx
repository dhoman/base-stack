import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CheckoutButton } from "@/components/billing/checkout-button";
import { formatAmount, formatInterval } from "@/components/billing/format";
import type { Plan } from "@/convex/billing";

interface PricingPlansProps {
  plans: Plan[];
}

/** One card per configured plan, priced from Stripe. */
export function PricingPlans({ plans }: PricingPlansProps): React.ReactElement {
  if (plans.length === 0) {
    return (
      <p className="text-center text-muted-foreground">
        No plans are available yet.
      </p>
    );
  }
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {plans.map((plan) => (
        <Card key={plan.lookupKey} className="flex flex-col">
          <CardHeader>
            <CardTitle>{plan.name}</CardTitle>
            {plan.description && (
              <CardDescription>{plan.description}</CardDescription>
            )}
          </CardHeader>
          <CardContent className="flex-1 space-y-4">
            <p>
              <span className="text-3xl font-bold">
                {formatAmount(plan.unitAmount, plan.currency)}
              </span>{" "}
              <span className="text-muted-foreground">
                {formatInterval(plan)}
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              {plan.capabilities.map((capability) => (
                <Badge key={capability} variant="secondary">
                  {capability}
                </Badge>
              ))}
            </div>
          </CardContent>
          <CardFooter>
            <CheckoutButton
              lookupKey={plan.lookupKey}
              label={plan.interval === null ? "Buy" : "Subscribe"}
            />
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}

import type { Plan } from "@/convex/billing";

export function formatAmount(
  amount: number | null,
  currency: string | null,
): string {
  if (amount === null || currency === null) {
    return "—";
  }
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(amount / 100);
}

export function formatInterval(
  plan: Pick<Plan, "interval" | "intervalCount">,
): string {
  if (plan.interval === null) {
    return "one-time";
  }
  return plan.intervalCount && plan.intervalCount > 1
    ? `every ${plan.intervalCount} ${plan.interval}s`
    : `per ${plan.interval}`;
}

/** Stripe period ends are Unix seconds; app timestamps are ISO strings. */
export function formatDate(value: number | string): string {
  const date =
    typeof value === "number" ? new Date(value * 1000) : new Date(value);
  return date.toLocaleDateString(undefined, { dateStyle: "medium" });
}

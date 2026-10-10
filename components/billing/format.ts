import type { Plan } from "@/convex/billing";

// Stripe amounts are integers in the currency's minor unit, except that
// zero-decimal currencies use whole units and three-decimal currencies use
// thousandths. https://docs.stripe.com/currencies#zero-decimal
const ZERO_DECIMAL = new Set([
  "BIF", "CLP", "DJF", "GNF", "JPY", "KMF", "KRW", "MGA",
  "PYG", "RWF", "UGX", "VND", "VUV", "XAF", "XOF", "XPF",
]);
const THREE_DECIMAL = new Set(["BHD", "JOD", "KWD", "OMR", "TND"]);

/** What a Stripe amount in `currency` is divided by to get major units. */
export function stripeAmountDivisor(currency: string): number {
  const code = currency.toUpperCase();
  if (ZERO_DECIMAL.has(code)) {
    return 1;
  }
  return THREE_DECIMAL.has(code) ? 1000 : 100;
}

export function formatAmount(
  amount: number | null,
  currency: string | null,
  locale?: string,
): string {
  if (amount === null || currency === null) {
    return "—";
  }
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(amount / stripeAmountDivisor(currency));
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

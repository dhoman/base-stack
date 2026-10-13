import Link from "next/link";
import { BillingSection } from "@/components/billing/billing-section";
import { Button } from "@/components/ui/button";

// Stripe redirects here after payment. Access arrives by webhook, usually
// within seconds, and the billing summary below updates live when it does.
export default function CheckoutSuccessPage(): React.ReactElement {
  return (
    <div className="w-full max-w-4xl mx-auto p-6">
      <h1 className="text-3xl font-bold mb-2">Thanks for your purchase</h1>
      <p className="text-muted-foreground mb-8">
        Your access appears below as soon as Stripe confirms the payment.
      </p>
      <BillingSection />
      <Button asChild variant="link" className="mt-6 px-0">
        <Link href="/protected">Back to the app</Link>
      </Button>
    </div>
  );
}

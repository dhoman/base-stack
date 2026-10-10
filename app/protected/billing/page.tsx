import { BillingSection } from "@/components/billing/billing-section";

export default function BillingPage(): React.ReactElement {
  return (
    <div className="w-full max-w-4xl mx-auto p-6">
      <h1 className="text-3xl font-bold mb-8">Billing</h1>
      <BillingSection />
    </div>
  );
}

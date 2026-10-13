import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function CheckoutCancelPage(): React.ReactElement {
  return (
    <div className="w-full max-w-xl mx-auto p-6 text-center">
      <h1 className="text-3xl font-bold mb-2">Checkout canceled</h1>
      <p className="text-muted-foreground mb-8">
        You were not charged. You can pick a plan again any time.
      </p>
      <Button asChild>
        <Link href="/pricing">Back to pricing</Link>
      </Button>
    </div>
  );
}

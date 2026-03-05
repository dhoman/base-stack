import Link from "next/link";
import { Button } from "@/components/ui/button";

interface SocialLoginButtonsProps {
  className?: string;
}

export function SocialLoginButtons({ className }: SocialLoginButtonsProps) {
  return (
    <div className={className}>
      <Button asChild className="w-full" variant="outline">
        <Link href="/auth/login">Continue with Clerk providers</Link>
      </Button>
    </div>
  );
}

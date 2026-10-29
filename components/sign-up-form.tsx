"use client";

import { cn } from "@/lib/utils";
import { SignUp } from "@clerk/nextjs";
import { MissingClerkNotice } from "@/components/missing-env-notice";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const HAS_CLERK = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

export function SignUpForm({
  className,
  ...props
}: React.ComponentPropsWithoutRef<"div">) {
  if (!HAS_CLERK) {
    return (
      <div className={cn("flex flex-col gap-6", className)} {...props}>
        <MissingClerkNotice />
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Sign up</CardTitle>
          <CardDescription>
            Create a new account with social providers or email
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SignUp
            routing="hash"
            appearance={{
              elements: {
                formButtonPrimary: 'bg-slate-900 hover:bg-slate-800',
                card: 'shadow-none border-0',
                headerTitle: 'hidden',
                headerSubtitle: 'hidden',
              }
            }}
            fallbackRedirectUrl="/protected"
            signInUrl="/auth/login"
          />
        </CardContent>
      </Card>
    </div>
  );
}

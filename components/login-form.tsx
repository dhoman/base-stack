"use client";

import { cn } from "@/lib/utils";
import { SignIn } from "@clerk/nextjs";
import { MissingClerkNotice } from "@/components/missing-env-notice";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const HAS_CLERK = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

export function LoginForm({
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
          <CardTitle className="text-2xl">Login</CardTitle>
          <CardDescription>
            Sign in to your account with social providers or email
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SignIn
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
            signUpUrl="/auth/sign-up"
          />
        </CardContent>
      </Card>
    </div>
  );
}

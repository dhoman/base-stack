"use client";

import { cn } from "@/lib/utils";
import { SignUp } from "@clerk/nextjs";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function SignUpForm({
  className,
  ...props
}: React.ComponentPropsWithoutRef<"div">) {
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
            redirectUrl="/protected"
            signInUrl="/auth/login"
          />
        </CardContent>
      </Card>
    </div>
  );
}

import { SignUpForm } from "@/components/sign-up-form";

// Force dynamic rendering to avoid Clerk validation during build
export const dynamic = 'force-dynamic';

export default function Page() {
  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <SignUpForm />
      </div>
    </div>
  );
}

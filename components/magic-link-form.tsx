import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export function MagicLinkForm() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">Magic Link</CardTitle>
        <CardDescription>
          Magic link sign-in is available through your Clerk sign-in flow.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button asChild className="w-full">
          <Link href="/auth/login">Go to sign in</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

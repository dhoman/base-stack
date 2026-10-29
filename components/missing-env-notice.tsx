import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface MissingEnvNoticeProps {
  title: string;
  variables: string[];
  children: React.ReactNode;
}

// Shown in place of a Clerk or Convex component when its env vars are unset,
// so local dev explains what to add instead of failing the whole page.
export function MissingEnvNotice({
  title,
  variables,
  children,
}: MissingEnvNoticeProps): React.ReactElement {
  return (
    <Card role="alert">
      <CardHeader>
        <CardTitle className="text-2xl">{title}</CardTitle>
        <CardDescription>{children}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="list-disc space-y-1 pl-5 font-mono text-sm">
          {variables.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted-foreground">
          Add them to <code>.env.local</code> and restart{" "}
          <code>npm run dev</code>. See GETTING_STARTED.md.
        </p>
      </CardContent>
    </Card>
  );
}

export function MissingClerkNotice(): React.ReactElement {
  return (
    <MissingEnvNotice
      title="Clerk isn't configured"
      variables={["NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "CLERK_SECRET_KEY"]}
    >
      Sign-in needs the <code>pk_test_</code> and <code>sk_test_</code> keys
      from your Clerk development instance (Clerk dashboard, API Keys).
      Production keys aren&apos;t needed locally.
    </MissingEnvNotice>
  );
}

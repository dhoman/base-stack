import { AppAgentTools } from "@/components/app-agent-tools";
import { AppLayout } from "@/components/app-layout";
import {
  MissingClerkNotice,
  MissingEnvNotice,
} from "@/components/missing-env-notice";
import { WebMcpOriginTrial } from "@/components/webmcp-origin-trial";

function MissingEnv(): React.ReactElement {
  // These pages read Convex as the signed-in user, so they need both.
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return <MissingClerkNotice />;
  }

  return (
    <MissingEnvNotice
      title="Convex isn't configured"
      variables={["NEXT_PUBLIC_CONVEX_URL", "CONVEX_DEPLOYMENT"]}
    >
      Run <code>npx convex dev</code> once. It creates a development deployment
      and writes both values to <code>.env.local</code>.
    </MissingEnvNotice>
  );
}

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (
    !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ||
    !process.env.NEXT_PUBLIC_CONVEX_URL
  ) {
    return (
      <AppLayout>
        <div className="mx-auto w-full max-w-md p-6 md:p-10">
          <MissingEnv />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <WebMcpOriginTrial />
      <AppAgentTools>{children}</AppAgentTools>
    </AppLayout>
  );
}

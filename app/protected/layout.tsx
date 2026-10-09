import { AppAgentTools } from "@/components/app-agent-tools";
import { AppLayout } from "@/components/app-layout";
import { WebMcpOriginTrial } from "@/components/webmcp-origin-trial";

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AppLayout>
      <WebMcpOriginTrial />
      <AppAgentTools>{children}</AppAgentTools>
    </AppLayout>
  );
}

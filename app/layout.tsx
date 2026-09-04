import type { Metadata } from "next";
import { ThemeProvider } from "next-themes";
import { ClerkProvider } from "@clerk/nextjs";
import { ConvexClientProvider } from "@/components/convex-client-provider";
import "./globals.css";

const defaultUrl =
  process.env.NEXT_PUBLIC_APP_URL ??
  (process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(defaultUrl),
  title: "Base Stack",
  description: "The fastest way to build apps with Next.js and Clerk",
};
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const clerkPublishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

  const body = (inner: React.ReactNode) => (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {inner}
        </ThemeProvider>
      </body>
    </html>
  );

  if (!clerkPublishableKey) {
    return body(children);
  }

  return (
    <ClerkProvider publishableKey={clerkPublishableKey}>
      {body(<ConvexClientProvider>{children}</ConvexClientProvider>)}
    </ClerkProvider>
  );
}

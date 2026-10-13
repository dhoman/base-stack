import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

describe("CheckoutButton without Clerk", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("renders a sign-in link instead of calling Clerk or Convex hooks", async () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");
    // RootLayout mounts neither provider without Clerk, so these hooks throw.
    vi.doMock("@clerk/nextjs", () => ({
      useAuth: () => {
        throw new Error("useAuth called without ClerkProvider");
      },
    }));
    vi.doMock("convex/react", () => ({
      useAction: () => {
        throw new Error("useAction called without ConvexProvider");
      },
    }));
    const { CheckoutButton } = await import(
      "@/components/billing/checkout-button"
    );

    render(<CheckoutButton lookupKey="pro_monthly" label="Subscribe" />);

    expect(screen.getByRole("link", { name: "Sign in to buy" })).toHaveAttribute(
      "href",
      "/auth/login?redirect_url=%2Fpricing",
    );
  });
});

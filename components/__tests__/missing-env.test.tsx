import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

describe("auth forms without Clerk", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.doUnmock("@clerk/nextjs");
    vi.resetModules();
  });

  it.each([
    ["LoginForm", "@/components/login-form"],
    ["SignUpForm", "@/components/sign-up-form"],
  ])("%s names the missing Clerk keys instead of rendering Clerk", async (name, path) => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");
    // RootLayout skips ClerkProvider without a key, so these components throw.
    vi.doMock("@clerk/nextjs", () => ({
      SignIn: () => {
        throw new Error("SignIn rendered without ClerkProvider");
      },
      SignUp: () => {
        throw new Error("SignUp rendered without ClerkProvider");
      },
    }));
    const mod = await import(path);
    const Form = mod[name];

    render(<Form />);

    expect(screen.getByRole("alert")).toHaveTextContent("Clerk isn't configured");
    expect(screen.getByText("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY")).toBeInTheDocument();
    expect(screen.getByText("CLERK_SECRET_KEY")).toBeInTheDocument();
  });
});

describe("ConvexClientProvider without a Convex URL", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("renders its children without Convex and warns", async () => {
    vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { ConvexClientProvider } = await import(
      "@/components/convex-client-provider"
    );

    render(
      <ConvexClientProvider>
        <p>Sign-in page</p>
      </ConvexClientProvider>,
    );

    expect(screen.getByText("Sign-in page")).toBeInTheDocument();
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("Missing NEXT_PUBLIC_CONVEX_URL"),
    );
  });
});

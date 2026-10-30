import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const clerkComponentProps = vi.hoisted(() => ({
  signIn: vi.fn(),
  signUp: vi.fn(),
}));

vi.mock("@clerk/nextjs", () => ({
  AuthenticateWithRedirectCallback: () => (
    <div data-testid="clerk-sso-callback" />
  ),
  SignIn: (props: Record<string, unknown>) => {
    clerkComponentProps.signIn(props);
    return <div data-testid="clerk-sign-in" />;
  },
  SignUp: (props: Record<string, unknown>) => {
    clerkComponentProps.signUp(props);
    return <div data-testid="clerk-sign-up" />;
  },
}));

describe("base-stack Clerk auth forms", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("renders Clerk's SignIn with the app's redirect and routing", async () => {
    // The forms read the key at import time and show a notice without it.
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_auth_forms");
    const { LoginForm } = await import("@/components/login-form");

    render(<LoginForm />);

    expect(screen.getByTestId("clerk-sign-in")).toBeTruthy();
    expect(clerkComponentProps.signIn).toHaveBeenCalledWith(
      expect.objectContaining({
        fallbackRedirectUrl: "/protected",
        routing: "hash",
        signUpUrl: "/auth/sign-up",
      }),
    );
  });

  it("renders Clerk's SignUp with the app's redirect and routing", async () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_auth_forms");
    const { SignUpForm } = await import("@/components/sign-up-form");

    render(<SignUpForm />);

    expect(screen.getByTestId("clerk-sign-up")).toBeTruthy();
    expect(clerkComponentProps.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        fallbackRedirectUrl: "/protected",
        routing: "hash",
        signInUrl: "/auth/login",
      }),
    );
  });
});

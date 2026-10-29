import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const clerkComponentProps = vi.hoisted(() => {
  // The forms read the key at import time and show a notice without it.
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = "pk_test_auth_forms";
  return {
    signIn: vi.fn(),
    signUp: vi.fn(),
  };
});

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

import { LoginForm } from "@/components/login-form";
import { SignUpForm } from "@/components/sign-up-form";

describe("base-stack Clerk auth forms", () => {
  it("renders Clerk's SignIn with the app's redirect and routing", () => {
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

  it("renders Clerk's SignUp with the app's redirect and routing", () => {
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

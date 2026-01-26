import "@testing-library/jest-dom/vitest";
import { afterAll, afterEach, beforeAll, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { server } from "./mocks/server";
import { mswDataStore } from "./mocks/handlers";
import { clerkMockState } from "./mocks/clerk";

// Mock Next.js router
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

// Mock next/headers
vi.mock("next/headers", () => ({
  cookies: () => ({
    get: vi.fn(),
    set: vi.fn(),
    delete: vi.fn(),
  }),
  headers: () => new Headers(),
}));

// Mock Clerk
vi.mock("@clerk/nextjs", async () => {
  const actual = await import("./mocks/clerk");
  return {
    useUser: actual.useUser,
    useAuth: actual.useAuth,
    ClerkProvider: actual.ClerkProvider,
    SignedIn: actual.SignedIn,
    SignedOut: actual.SignedOut,
    UserButton: actual.UserButton,
    SignInButton: actual.SignInButton,
  };
});

vi.mock("@clerk/nextjs/server", async () => {
  const actual = await import("./mocks/clerk");
  return {
    auth: actual.auth,
  };
});

// Start MSW server before tests
beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});

// Reset handlers and cleanup after each test
afterEach(() => {
  cleanup();
  server.resetHandlers();
  mswDataStore.reset();
  clerkMockState.reset();
  vi.clearAllMocks();
});

// Close server after all tests
afterAll(() => {
  server.close();
});

import { vi } from "vitest";

// Factory for creating mock user objects
export function createMockUser(overrides: Partial<MockUser> = {}): MockUser {
  return {
    id: "user_test123",
    firstName: "Test",
    lastName: "User",
    emailAddresses: [{ emailAddress: "test@example.com" }],
    ...overrides,
  };
}

interface MockUser {
  id: string;
  firstName: string | null;
  lastName: string | null;
  emailAddresses: { emailAddress: string }[];
}

// Default mock state
let mockUser: MockUser | null = createMockUser();
let mockIsSignedIn = true;
let mockIsLoaded = true;

// Control functions for tests
export const clerkMockState = {
  setUser: (user: MockUser | null) => {
    mockUser = user;
  },
  setSignedIn: (signedIn: boolean) => {
    mockIsSignedIn = signedIn;
    if (!signedIn) mockUser = null;
  },
  setLoaded: (loaded: boolean) => {
    mockIsLoaded = loaded;
  },
  reset: () => {
    mockUser = createMockUser();
    mockIsSignedIn = true;
    mockIsLoaded = true;
  },
};

// Mock useUser hook
export const useUser = vi.fn(() => ({
  user: mockUser,
  isSignedIn: mockIsSignedIn,
  isLoaded: mockIsLoaded,
}));

// Mock useAuth hook
export const useAuth = vi.fn(() => ({
  userId: mockUser?.id ?? null,
  isSignedIn: mockIsSignedIn,
  isLoaded: mockIsLoaded,
  getToken: vi.fn().mockResolvedValue("mock-token"),
}));

// Mock auth() server function
export const auth = vi.fn().mockResolvedValue({
  userId: mockUser?.id ?? null,
  getToken: vi.fn().mockResolvedValue("mock-token"),
});

// Mock ClerkProvider component
export const ClerkProvider = ({ children }: { children: React.ReactNode }) =>
  children;

// Mock SignedIn component
export const SignedIn = ({ children }: { children: React.ReactNode }) =>
  mockIsSignedIn ? children : null;

// Mock SignedOut component
export const SignedOut = ({ children }: { children: React.ReactNode }) =>
  !mockIsSignedIn ? children : null;

// Mock UserButton component
export const UserButton = () => null;

// Mock SignInButton component
export const SignInButton = ({ children }: { children?: React.ReactNode }) =>
  children ?? null;

// Setup mock for @clerk/nextjs
export function setupClerkMock(): void {
  vi.mock("@clerk/nextjs", () => ({
    useUser,
    useAuth,
    ClerkProvider,
    SignedIn,
    SignedOut,
    UserButton,
    SignInButton,
  }));

  vi.mock("@clerk/nextjs/server", () => ({
    auth,
  }));
}

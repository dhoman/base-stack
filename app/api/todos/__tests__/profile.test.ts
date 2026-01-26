import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// Mock the Clerk auth
const mockAuth = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({
  auth: () => mockAuth(),
}));

// Mock the Supabase client
const mockSupabaseClient = {
  from: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  insert: vi.fn().mockReturnThis(),
  single: vi.fn(),
  maybeSingle: vi.fn(),
};

vi.mock("@/lib/supabase/client-with-token", () => ({
  createClientWithToken: () => mockSupabaseClient,
}));

// Import after mocks are set up
import { GET, POST } from "../profile/route";

describe("Profile API Routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset mock implementations
    mockSupabaseClient.from.mockReturnThis();
    mockSupabaseClient.select.mockReturnThis();
    mockSupabaseClient.insert.mockReturnThis();
  });

  describe("GET /api/todos/profile", () => {
    it("should return 401 when user is not authenticated", async () => {
      mockAuth.mockResolvedValue({ userId: null, getToken: vi.fn() });

      const response = await GET();

      expect(response.status).toBe(401);
      const data = await response.json();
      expect(data.error).toBe("Unauthorized");
    });

    it("should return 401 when token cannot be obtained", async () => {
      mockAuth.mockResolvedValue({
        userId: "user_123",
        getToken: vi.fn().mockResolvedValue(null),
      });

      const response = await GET();

      expect(response.status).toBe(401);
      const data = await response.json();
      expect(data.error).toBe("Failed to get auth token");
    });

    it("should return profile when authenticated", async () => {
      const mockProfile = {
        id: "profile-1",
        clerk_user_id: "user_123",
        email: "test@example.com",
        name: "Test User",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      mockAuth.mockResolvedValue({
        userId: "user_123",
        getToken: vi.fn().mockResolvedValue("mock-token"),
      });

      mockSupabaseClient.single.mockResolvedValue({
        data: mockProfile,
        error: null,
      });

      const response = await GET();

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data).toEqual(mockProfile);
    });

    it("should return null when profile does not exist (PGRST116)", async () => {
      mockAuth.mockResolvedValue({
        userId: "user_123",
        getToken: vi.fn().mockResolvedValue("mock-token"),
      });

      mockSupabaseClient.single.mockResolvedValue({
        data: null,
        error: { code: "PGRST116", message: "No rows found" },
      });

      const response = await GET();

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data).toBeNull();
    });

    it("should return 500 on database error", async () => {
      mockAuth.mockResolvedValue({
        userId: "user_123",
        getToken: vi.fn().mockResolvedValue("mock-token"),
      });

      mockSupabaseClient.single.mockResolvedValue({
        data: null,
        error: { code: "SOME_ERROR", message: "Database error" },
      });

      const response = await GET();

      expect(response.status).toBe(500);
      const data = await response.json();
      expect(data.error).toBe("Failed to fetch profile");
    });
  });

  describe("POST /api/todos/profile", () => {
    it("should return 401 when user is not authenticated", async () => {
      mockAuth.mockResolvedValue({ userId: null, getToken: vi.fn() });

      const request = new NextRequest("http://localhost/api/todos/profile", {
        method: "POST",
        body: JSON.stringify({ email: "test@example.com" }),
      });

      const response = await POST(request);

      expect(response.status).toBe(401);
      const data = await response.json();
      expect(data.error).toBe("Unauthorized");
    });

    it("should return 401 when token cannot be obtained", async () => {
      mockAuth.mockResolvedValue({
        userId: "user_123",
        getToken: vi.fn().mockResolvedValue(null),
      });

      const request = new NextRequest("http://localhost/api/todos/profile", {
        method: "POST",
        body: JSON.stringify({ email: "test@example.com" }),
      });

      const response = await POST(request);

      expect(response.status).toBe(401);
      const data = await response.json();
      expect(data.error).toContain("Failed to get auth token");
    });

    it("should create and return profile when authenticated", async () => {
      const mockProfile = {
        id: "profile-1",
        clerk_user_id: "user_123",
        email: "test@example.com",
        name: "Test User",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      mockAuth.mockResolvedValue({
        userId: "user_123",
        getToken: vi.fn().mockResolvedValue("mock-token"),
      });

      // Mock getProfile returning null (no existing profile)
      mockSupabaseClient.single
        .mockResolvedValueOnce({
          data: null,
          error: { code: "PGRST116", message: "No rows found" },
        })
        // Mock createProfile returning new profile
        .mockResolvedValueOnce({
          data: mockProfile,
          error: null,
        });

      const request = new NextRequest("http://localhost/api/todos/profile", {
        method: "POST",
        body: JSON.stringify({ email: "test@example.com", name: "Test User" }),
        headers: {
          "Content-Type": "application/json",
        },
      });

      const response = await POST(request);

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data).toEqual(mockProfile);
    });

    it("should return existing profile if it already exists", async () => {
      const existingProfile = {
        id: "profile-1",
        clerk_user_id: "user_123",
        email: "existing@example.com",
        name: "Existing User",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      mockAuth.mockResolvedValue({
        userId: "user_123",
        getToken: vi.fn().mockResolvedValue("mock-token"),
      });

      // Mock getProfile returning existing profile
      mockSupabaseClient.single.mockResolvedValue({
        data: existingProfile,
        error: null,
      });

      const request = new NextRequest("http://localhost/api/todos/profile", {
        method: "POST",
        body: JSON.stringify({ email: "test@example.com", name: "Test User" }),
        headers: {
          "Content-Type": "application/json",
        },
      });

      const response = await POST(request);

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data).toEqual(existingProfile);
    });

    it("should return 500 on database error during profile creation", async () => {
      mockAuth.mockResolvedValue({
        userId: "user_123",
        getToken: vi.fn().mockResolvedValue("mock-token"),
      });

      // Mock getProfile returning null
      mockSupabaseClient.single
        .mockResolvedValueOnce({
          data: null,
          error: { code: "PGRST116", message: "No rows found" },
        })
        // Mock createProfile failing
        .mockResolvedValueOnce({
          data: null,
          error: { code: "SOME_ERROR", message: "Insert failed" },
        });

      const request = new NextRequest("http://localhost/api/todos/profile", {
        method: "POST",
        body: JSON.stringify({ email: "test@example.com" }),
        headers: {
          "Content-Type": "application/json",
        },
      });

      const response = await POST(request);

      expect(response.status).toBe(500);
      const data = await response.json();
      expect(data.error).toBe("Failed to create profile");
    });
  });
});

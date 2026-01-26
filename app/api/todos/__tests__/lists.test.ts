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
  delete: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  order: vi.fn().mockReturnThis(),
  single: vi.fn(),
};

vi.mock("@/lib/supabase/client-with-token", () => ({
  createClientWithToken: () => mockSupabaseClient,
}));

// Import after mocks are set up
import { GET, POST } from "../lists/route";

describe("Lists API Routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset mock implementations
    mockSupabaseClient.from.mockReturnThis();
    mockSupabaseClient.select.mockReturnThis();
    mockSupabaseClient.insert.mockReturnThis();
    mockSupabaseClient.delete.mockReturnThis();
    mockSupabaseClient.eq.mockReturnThis();
    mockSupabaseClient.order.mockReturnThis();
  });

  describe("GET /api/todos/lists", () => {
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

    it("should return empty array when no lists exist", async () => {
      mockAuth.mockResolvedValue({
        userId: "user_123",
        getToken: vi.fn().mockResolvedValue("mock-token"),
      });

      mockSupabaseClient.order.mockResolvedValue({
        data: [],
        error: null,
      });

      const response = await GET();

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data).toEqual([]);
    });

    it("should return lists when they exist", async () => {
      const mockLists = [
        {
          id: "list-1",
          title: "First List",
          description: null,
          owner_id: "profile-1",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        {
          id: "list-2",
          title: "Second List",
          description: "A description",
          owner_id: "profile-1",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ];

      mockAuth.mockResolvedValue({
        userId: "user_123",
        getToken: vi.fn().mockResolvedValue("mock-token"),
      });

      mockSupabaseClient.order.mockResolvedValue({
        data: mockLists,
        error: null,
      });

      const response = await GET();

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data).toEqual(mockLists);
      expect(data).toHaveLength(2);
    });

    it("should return 500 on database error", async () => {
      mockAuth.mockResolvedValue({
        userId: "user_123",
        getToken: vi.fn().mockResolvedValue("mock-token"),
      });

      mockSupabaseClient.order.mockResolvedValue({
        data: null,
        error: { code: "SOME_ERROR", message: "Database error" },
      });

      const response = await GET();

      expect(response.status).toBe(500);
      const data = await response.json();
      expect(data.error).toBe("Failed to fetch lists");
    });
  });

  describe("POST /api/todos/lists", () => {
    it("should return 401 when user is not authenticated", async () => {
      mockAuth.mockResolvedValue({ userId: null, getToken: vi.fn() });

      const request = new NextRequest("http://localhost/api/todos/lists", {
        method: "POST",
        body: JSON.stringify({ title: "New List" }),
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

      const request = new NextRequest("http://localhost/api/todos/lists", {
        method: "POST",
        body: JSON.stringify({ title: "New List" }),
      });

      const response = await POST(request);

      expect(response.status).toBe(401);
      const data = await response.json();
      expect(data.error).toBe("Failed to get auth token");
    });

    it("should create and return a new list", async () => {
      const mockProfile = {
        id: "profile-1",
        clerk_user_id: "user_123",
        email: "test@example.com",
        name: "Test User",
      };

      const mockNewList = {
        id: "list-new",
        title: "New List",
        description: "A test list",
        owner_id: "profile-1",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      mockAuth.mockResolvedValue({
        userId: "user_123",
        getToken: vi.fn().mockResolvedValue("mock-token"),
      });

      // Mock getProfile
      mockSupabaseClient.single
        .mockResolvedValueOnce({
          data: mockProfile,
          error: null,
        })
        // Mock createTodoList
        .mockResolvedValueOnce({
          data: mockNewList,
          error: null,
        });

      const request = new NextRequest("http://localhost/api/todos/lists", {
        method: "POST",
        body: JSON.stringify({ title: "New List", description: "A test list" }),
        headers: {
          "Content-Type": "application/json",
        },
      });

      const response = await POST(request);

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data).toEqual(mockNewList);
    });

    it("should create list with only title (no description)", async () => {
      const mockProfile = {
        id: "profile-1",
        clerk_user_id: "user_123",
        email: "test@example.com",
        name: "Test User",
      };

      const mockNewList = {
        id: "list-new",
        title: "Simple List",
        description: null,
        owner_id: "profile-1",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      mockAuth.mockResolvedValue({
        userId: "user_123",
        getToken: vi.fn().mockResolvedValue("mock-token"),
      });

      mockSupabaseClient.single
        .mockResolvedValueOnce({
          data: mockProfile,
          error: null,
        })
        .mockResolvedValueOnce({
          data: mockNewList,
          error: null,
        });

      const request = new NextRequest("http://localhost/api/todos/lists", {
        method: "POST",
        body: JSON.stringify({ title: "Simple List" }),
        headers: {
          "Content-Type": "application/json",
        },
      });

      const response = await POST(request);

      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.title).toBe("Simple List");
      expect(data.description).toBeNull();
    });

    it("should return 500 when profile is not found", async () => {
      mockAuth.mockResolvedValue({
        userId: "user_123",
        getToken: vi.fn().mockResolvedValue("mock-token"),
      });

      // Mock getProfile returning null (no profile exists)
      mockSupabaseClient.single.mockResolvedValue({
        data: null,
        error: { code: "PGRST116", message: "No rows found" },
      });

      const request = new NextRequest("http://localhost/api/todos/lists", {
        method: "POST",
        body: JSON.stringify({ title: "New List" }),
        headers: {
          "Content-Type": "application/json",
        },
      });

      const response = await POST(request);

      expect(response.status).toBe(500);
      const data = await response.json();
      expect(data.error).toBe("Failed to create list");
    });

    it("should return 500 on database error during list creation", async () => {
      const mockProfile = {
        id: "profile-1",
        clerk_user_id: "user_123",
        email: "test@example.com",
        name: "Test User",
      };

      mockAuth.mockResolvedValue({
        userId: "user_123",
        getToken: vi.fn().mockResolvedValue("mock-token"),
      });

      mockSupabaseClient.single
        .mockResolvedValueOnce({
          data: mockProfile,
          error: null,
        })
        .mockResolvedValueOnce({
          data: null,
          error: { code: "INSERT_ERROR", message: "Failed to insert" },
        });

      const request = new NextRequest("http://localhost/api/todos/lists", {
        method: "POST",
        body: JSON.stringify({ title: "New List" }),
        headers: {
          "Content-Type": "application/json",
        },
      });

      const response = await POST(request);

      expect(response.status).toBe(500);
      const data = await response.json();
      expect(data.error).toBe("Failed to create list");
    });
  });
});

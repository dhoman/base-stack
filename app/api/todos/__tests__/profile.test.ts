import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockAuth = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({
  auth: () => mockAuth(),
}));

const mockTodoService = {
  getProfile: vi.fn(),
  ensureProfile: vi.fn(),
};

vi.mock("@/lib/todo-service-server", () => ({
  createTodoService: () => mockTodoService,
}));

import { GET, POST } from "../profile/route";

describe("Profile API Routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("GET /api/todos/profile", () => {
    it("returns 401 when user is not authenticated", async () => {
      mockAuth.mockResolvedValue({ userId: null });

      const response = await GET();

      expect(response.status).toBe(401);
      expect((await response.json()).error).toBe("Unauthorized");
    });

    it("returns profile when authenticated", async () => {
      const mockProfile = {
        id: "profile-1",
        clerk_user_id: "user_123",
        email: "test@example.com",
        name: "Test User",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      mockAuth.mockResolvedValue({ userId: "user_123" });
      mockTodoService.getProfile.mockResolvedValue(mockProfile);

      const response = await GET();

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(mockProfile);
    });
  });

  describe("POST /api/todos/profile", () => {
    it("returns 401 when user is not authenticated", async () => {
      mockAuth.mockResolvedValue({ userId: null });

      const request = new NextRequest("http://localhost/api/todos/profile", {
        method: "POST",
        body: JSON.stringify({ email: "test@example.com" }),
      });

      const response = await POST(request);

      expect(response.status).toBe(401);
      expect((await response.json()).error).toBe("Unauthorized");
    });

    it("creates and returns profile", async () => {
      const mockProfile = {
        id: "profile-1",
        clerk_user_id: "user_123",
        email: "test@example.com",
        name: "Test User",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      mockAuth.mockResolvedValue({ userId: "user_123" });
      mockTodoService.ensureProfile.mockResolvedValue(mockProfile);

      const request = new NextRequest("http://localhost/api/todos/profile", {
        method: "POST",
        body: JSON.stringify({ email: "test@example.com", name: "Test User" }),
        headers: { "Content-Type": "application/json" },
      });

      const response = await POST(request);

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(mockProfile);
    });
  });
});

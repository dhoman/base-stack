import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockAuth = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({
  auth: () => mockAuth(),
}));

const mockTodoService = {
  getTodoLists: vi.fn(),
  createTodoList: vi.fn(),
};

vi.mock("@/lib/todo-service-server", () => ({
  createTodoService: () => mockTodoService,
}));

import { GET, POST } from "../lists/route";

describe("Lists API Routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("GET /api/todos/lists", () => {
    it("returns 401 when user is not authenticated", async () => {
      mockAuth.mockResolvedValue({ userId: null });

      const response = await GET();

      expect(response.status).toBe(401);
      expect((await response.json()).error).toBe("Unauthorized");
    });

    it("returns lists when authenticated", async () => {
      const mockLists = [
        {
          id: "list-1",
          title: "First List",
          description: null,
          owner_id: "user_123",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ];

      mockAuth.mockResolvedValue({ userId: "user_123" });
      mockTodoService.getTodoLists.mockResolvedValue(mockLists);

      const response = await GET();

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(mockLists);
    });

    it("returns 500 on service error", async () => {
      mockAuth.mockResolvedValue({ userId: "user_123" });
      mockTodoService.getTodoLists.mockRejectedValue(new Error("boom"));

      const response = await GET();

      expect(response.status).toBe(500);
      expect((await response.json()).error).toBe("Failed to fetch lists");
    });
  });

  describe("POST /api/todos/lists", () => {
    it("returns 401 when user is not authenticated", async () => {
      mockAuth.mockResolvedValue({ userId: null });

      const request = new NextRequest("http://localhost/api/todos/lists", {
        method: "POST",
        body: JSON.stringify({ title: "New List" }),
      });

      const response = await POST(request);

      expect(response.status).toBe(401);
      expect((await response.json()).error).toBe("Unauthorized");
    });

    it("creates and returns a list", async () => {
      const mockNewList = {
        id: "list-new",
        title: "New List",
        description: "A test list",
        owner_id: "user_123",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      mockAuth.mockResolvedValue({ userId: "user_123" });
      mockTodoService.createTodoList.mockResolvedValue(mockNewList);

      const request = new NextRequest("http://localhost/api/todos/lists", {
        method: "POST",
        body: JSON.stringify({ title: "New List", description: "A test list" }),
        headers: { "Content-Type": "application/json" },
      });

      const response = await POST(request);

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(mockNewList);
    });
  });
});

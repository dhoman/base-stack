import { describe, it, expect, beforeEach } from "vitest";
import { todoService } from "../todo-service";
import { mswDataStore } from "../../tests/mocks/handlers";
import {
  createMockProfile,
  createMockTodoList,
  createMockTodoItem,
} from "../../tests/mocks/supabase";

describe("todoService", () => {
  beforeEach(() => {
    mswDataStore.reset();
  });

  describe("Profile operations", () => {
    describe("ensureProfile", () => {
      it("should create a profile with email and name", async () => {
        const profile = await todoService.ensureProfile(
          "newuser@example.com",
          "New User"
        );

        expect(profile).toMatchObject({
          email: "newuser@example.com",
          name: "New User",
        });
        expect(profile.id).toBeDefined();
        expect(profile.created_at).toBeDefined();
      });

      it("should create a profile with only email", async () => {
        const profile = await todoService.ensureProfile("minimal@example.com");

        expect(profile.email).toBe("minimal@example.com");
        expect(profile.name).toBeNull();
      });
    });

    describe("getProfile", () => {
      it("should return the current user profile", async () => {
        const existingProfile = createMockProfile({
          email: "existing@example.com",
          name: "Existing User",
        });
        mswDataStore.setProfile(existingProfile);

        const profile = await todoService.getProfile();

        expect(profile).toMatchObject({
          email: "existing@example.com",
          name: "Existing User",
        });
      });
    });
  });

  describe("Todo list operations", () => {
    describe("getTodoLists", () => {
      it("should return all todo lists", async () => {
        const lists = await todoService.getTodoLists();

        expect(lists).toHaveLength(1);
        expect(lists[0].title).toBe("My First List");
      });

      it("should return empty array when no lists exist", async () => {
        mswDataStore.setLists([]);

        const lists = await todoService.getTodoLists();

        expect(lists).toEqual([]);
      });
    });

    describe("createTodoList", () => {
      it("should create a new list with title", async () => {
        const list = await todoService.createTodoList("New List");

        expect(list.title).toBe("New List");
        expect(list.id).toBeDefined();
      });

      it("should create a new list with title and description", async () => {
        const list = await todoService.createTodoList(
          "Described List",
          "A test description"
        );

        expect(list.title).toBe("Described List");
        expect(list.description).toBe("A test description");
      });

      it("should add new list to existing lists", async () => {
        const initialLists = await todoService.getTodoLists();
        await todoService.createTodoList("Another List");
        const updatedLists = await todoService.getTodoLists();

        expect(updatedLists.length).toBe(initialLists.length + 1);
      });
    });

    describe("deleteTodoList", () => {
      it("should delete a list", async () => {
        const lists = await todoService.getTodoLists();
        const listToDelete = lists[0];

        await todoService.deleteTodoList(listToDelete.id);
        const updatedLists = await todoService.getTodoLists();

        expect(updatedLists.find((l) => l.id === listToDelete.id)).toBeUndefined();
      });
    });
  });

  describe("Todo item operations", () => {
    beforeEach(() => {
      // Ensure we have a list with items
      mswDataStore.setLists([
        createMockTodoList({ id: "list-1", title: "Test List" }),
      ]);
      mswDataStore.setItems([
        createMockTodoItem({
          id: "item-1",
          title: "Task 1",
          list_id: "list-1",
          sort_order: 0,
        }),
        createMockTodoItem({
          id: "item-2",
          title: "Task 2",
          list_id: "list-1",
          sort_order: 1,
        }),
      ]);
    });

    describe("getTodoItems", () => {
      it("should return items for a list", async () => {
        const items = await todoService.getTodoItems("list-1");

        expect(items).toHaveLength(2);
        expect(items[0].title).toBe("Task 1");
        expect(items[1].title).toBe("Task 2");
      });

      it("should return items sorted by sort_order", async () => {
        const items = await todoService.getTodoItems("list-1");

        expect(items[0].sort_order).toBeLessThan(items[1].sort_order);
      });

      it("should return empty array for list with no items", async () => {
        mswDataStore.setLists([
          createMockTodoList({ id: "empty-list", title: "Empty List" }),
        ]);

        const items = await todoService.getTodoItems("empty-list");

        expect(items).toEqual([]);
      });
    });

    describe("createTodoItem", () => {
      it("should create a new item in a list", async () => {
        const item = await todoService.createTodoItem("list-1", "New Task");

        expect(item.title).toBe("New Task");
        expect(item.list_id).toBe("list-1");
        expect(item.completed).toBe(false);
      });

      it("should create item with description", async () => {
        const item = await todoService.createTodoItem(
          "list-1",
          "Described Task",
          "Task description"
        );

        expect(item.title).toBe("Described Task");
        expect(item.description).toBe("Task description");
      });
    });

    describe("updateTodoItem", () => {
      it("should update item completed status", async () => {
        const updated = await todoService.updateTodoItem("item-1", {
          completed: true,
        });

        expect(updated.completed).toBe(true);
        expect(updated.completed_at).toBeDefined();
      });

      it("should update item title", async () => {
        const updated = await todoService.updateTodoItem("item-1", {
          title: "Updated Title",
        });

        expect(updated.title).toBe("Updated Title");
      });

      it("should update multiple fields at once", async () => {
        const updated = await todoService.updateTodoItem("item-1", {
          title: "Updated",
          completed: true,
        });

        expect(updated.title).toBe("Updated");
        expect(updated.completed).toBe(true);
      });
    });

    describe("deleteTodoItem", () => {
      it("should delete an item", async () => {
        await todoService.deleteTodoItem("item-1");
        const items = await todoService.getTodoItems("list-1");

        expect(items.find((i) => i.id === "item-1")).toBeUndefined();
        expect(items).toHaveLength(1);
      });
    });

    describe("reorderTodoItem", () => {
      it("should reorder item up", async () => {
        await todoService.reorderTodoItem("item-2", "up");
        const items = await todoService.getTodoItems("list-1");

        // After reordering, item-2 should come before item-1
        const item2Index = items.findIndex((i) => i.id === "item-2");
        const item1Index = items.findIndex((i) => i.id === "item-1");
        expect(item2Index).toBeLessThan(item1Index);
      });

      it("should reorder item down", async () => {
        await todoService.reorderTodoItem("item-1", "down");
        const items = await todoService.getTodoItems("list-1");

        // After reordering, item-1 should come after item-2
        const item1Index = items.findIndex((i) => i.id === "item-1");
        const item2Index = items.findIndex((i) => i.id === "item-2");
        expect(item1Index).toBeGreaterThan(item2Index);
      });
    });
  });
});

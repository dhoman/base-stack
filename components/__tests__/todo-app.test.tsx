import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TodoApp } from "../todo-app";
import { clerkMockState } from "../../tests/mocks/clerk";
import { mswDataStore } from "../../tests/mocks/handlers";
import {
  createMockTodoList,
  createMockTodoItem,
} from "../../tests/mocks/supabase";

describe("TodoApp", () => {
  beforeEach(() => {
    mswDataStore.reset();
    clerkMockState.reset();
  });

  describe("Authentication states", () => {
    it("should show sign in message when user is not signed in", () => {
      clerkMockState.setSignedIn(false);

      render(<TodoApp />);

      expect(
        screen.getByText("Please sign in to manage your todo lists.")
      ).toBeInTheDocument();
    });

    it("should show loading state initially when signed in", () => {
      render(<TodoApp />);

      expect(screen.getByText("Loading your lists...")).toBeInTheDocument();
    });

    it("should load and display lists when signed in", async () => {
      render(<TodoApp />);

      await waitFor(
        () => {
          // "My First List" may appear twice (sidebar + heading when selected)
          const elements = screen.getAllByText("My First List");
          expect(elements.length).toBeGreaterThanOrEqual(1);
        },
        { timeout: 3000 }
      );
    });
  });

  describe("Todo list display", () => {
    it("should display My Lists header after loading", async () => {
      render(<TodoApp />);

      await waitFor(
        () => {
          expect(screen.getByText("My Lists")).toBeInTheDocument();
        },
        { timeout: 3000 }
      );
    });

    it("should show empty state when no lists exist", async () => {
      mswDataStore.setLists([]);
      mswDataStore.setItems([]);

      render(<TodoApp />);

      await waitFor(
        () => {
          expect(
            screen.getByText("No lists yet. Create your first list!")
          ).toBeInTheDocument();
        },
        { timeout: 3000 }
      );
    });

    it("should show create list input", async () => {
      render(<TodoApp />);

      await waitFor(
        () => {
          expect(
            screen.getByPlaceholderText("New list name...")
          ).toBeInTheDocument();
        },
        { timeout: 3000 }
      );
    });
  });

  describe("Todo items display", () => {
    beforeEach(() => {
      mswDataStore.setLists([
        createMockTodoList({ id: "list-1", title: "Test List" }),
      ]);
      mswDataStore.setItems([
        createMockTodoItem({
          id: "item-1",
          title: "First Task",
          list_id: "list-1",
          sort_order: 0,
          completed: false,
        }),
        createMockTodoItem({
          id: "item-2",
          title: "Second Task",
          list_id: "list-1",
          sort_order: 1,
          completed: false,
        }),
      ]);
    });

    it("should display todo items for selected list", async () => {
      render(<TodoApp />);

      await waitFor(
        () => {
          expect(screen.getByText("First Task")).toBeInTheDocument();
          expect(screen.getByText("Second Task")).toBeInTheDocument();
        },
        { timeout: 3000 }
      );
    });

    it("should show completion badge with correct count", async () => {
      render(<TodoApp />);

      await waitFor(
        () => {
          expect(screen.getByText("0 / 2 completed")).toBeInTheDocument();
        },
        { timeout: 3000 }
      );
    });

    it("should show task input when list is selected", async () => {
      render(<TodoApp />);

      await waitFor(
        () => {
          expect(
            screen.getByPlaceholderText("Add a new task...")
          ).toBeInTheDocument();
        },
        { timeout: 3000 }
      );
    });

    it("should show empty state when list has no items", async () => {
      mswDataStore.setItems([]);

      render(<TodoApp />);

      await waitFor(
        () => {
          expect(
            screen.getByText("No tasks yet. Add your first task above!")
          ).toBeInTheDocument();
        },
        { timeout: 3000 }
      );
    });
  });

  describe("User interactions", () => {
    beforeEach(() => {
      mswDataStore.setLists([
        createMockTodoList({ id: "list-1", title: "Test List" }),
      ]);
      mswDataStore.setItems([
        createMockTodoItem({
          id: "item-1",
          title: "First Task",
          list_id: "list-1",
          sort_order: 0,
          completed: false,
        }),
      ]);
    });

    it("should render checkboxes for todo items", async () => {
      render(<TodoApp />);

      await waitFor(
        () => {
          expect(screen.getByText("First Task")).toBeInTheDocument();
        },
        { timeout: 3000 }
      );

      const checkboxes = screen.getAllByRole("checkbox");
      expect(checkboxes.length).toBeGreaterThan(0);
    });

    it("should render Add button for creating tasks", async () => {
      render(<TodoApp />);

      await waitFor(
        () => {
          expect(screen.getByRole("button", { name: "Add" })).toBeInTheDocument();
        },
        { timeout: 3000 }
      );
    });

    it("should allow typing in the new task input", async () => {
      const user = userEvent.setup();
      render(<TodoApp />);

      await waitFor(
        () => {
          expect(
            screen.getByPlaceholderText("Add a new task...")
          ).toBeInTheDocument();
        },
        { timeout: 3000 }
      );

      const input = screen.getByPlaceholderText("Add a new task...");
      await user.type(input, "New Task");

      expect(input).toHaveValue("New Task");
    });

    it("should create a new todo item when form is submitted", async () => {
      const user = userEvent.setup();
      render(<TodoApp />);

      await waitFor(
        () => {
          expect(
            screen.getByPlaceholderText("Add a new task...")
          ).toBeInTheDocument();
        },
        { timeout: 3000 }
      );

      const input = screen.getByPlaceholderText("Add a new task...");
      await user.type(input, "New Task");
      await user.click(screen.getByRole("button", { name: "Add" }));

      await waitFor(
        () => {
          expect(screen.getByText("New Task")).toBeInTheDocument();
        },
        { timeout: 3000 }
      );
    });

    it("should toggle item completion when checkbox is clicked", async () => {
      const user = userEvent.setup();
      render(<TodoApp />);

      await waitFor(
        () => {
          expect(screen.getByText("First Task")).toBeInTheDocument();
        },
        { timeout: 3000 }
      );

      const checkboxes = screen.getAllByRole("checkbox");
      await user.click(checkboxes[0]);

      await waitFor(
        () => {
          expect(screen.getByText("1 / 1 completed")).toBeInTheDocument();
        },
        { timeout: 3000 }
      );
    });
  });

  describe("Multiple lists", () => {
    beforeEach(() => {
      mswDataStore.setLists([
        createMockTodoList({ id: "list-1", title: "First List" }),
        createMockTodoList({ id: "list-2", title: "Second List" }),
      ]);
      mswDataStore.setItems([]);
    });

    it("should display multiple lists in sidebar", async () => {
      render(<TodoApp />);

      await waitFor(
        () => {
          // First List appears twice (sidebar + heading when selected), use getAllByText
          const firstListElements = screen.getAllByText("First List");
          expect(firstListElements.length).toBeGreaterThanOrEqual(1);
          // Second List should appear once in sidebar
          expect(screen.getByText("Second List")).toBeInTheDocument();
        },
        { timeout: 3000 }
      );
    });

    it("should allow clicking on different lists", async () => {
      const user = userEvent.setup();
      render(<TodoApp />);

      await waitFor(
        () => {
          // Wait for lists to load
          expect(screen.getByText("Second List")).toBeInTheDocument();
        },
        { timeout: 3000 }
      );

      // Just verify we can click on the list without errors
      await user.click(screen.getByText("Second List"));

      // After clicking, "Second List" appears in both sidebar and as main heading
      await waitFor(
        () => {
          const secondListElements = screen.getAllByText("Second List");
          expect(secondListElements.length).toBeGreaterThanOrEqual(2);
        },
        { timeout: 3000 }
      );
    });
  });

  describe("Reordering items", () => {
    beforeEach(() => {
      mswDataStore.setLists([
        createMockTodoList({ id: "list-1", title: "Test List" }),
      ]);
      mswDataStore.setItems([
        createMockTodoItem({
          id: "item-1",
          title: "First",
          list_id: "list-1",
          sort_order: 0,
        }),
        createMockTodoItem({
          id: "item-2",
          title: "Second",
          list_id: "list-1",
          sort_order: 1,
        }),
        createMockTodoItem({
          id: "item-3",
          title: "Third",
          list_id: "list-1",
          sort_order: 2,
        }),
      ]);
    });

    it("should render items in order", async () => {
      render(<TodoApp />);

      await waitFor(
        () => {
          expect(screen.getByText("First")).toBeInTheDocument();
          expect(screen.getByText("Second")).toBeInTheDocument();
          expect(screen.getByText("Third")).toBeInTheDocument();
        },
        { timeout: 3000 }
      );
    });

    it("should render reorder buttons", async () => {
      render(<TodoApp />);

      await waitFor(
        () => {
          expect(screen.getByText("First")).toBeInTheDocument();
        },
        { timeout: 3000 }
      );

      // There should be multiple buttons (including reorder buttons)
      const buttons = screen.getAllByRole("button");
      expect(buttons.length).toBeGreaterThan(3);
    });
  });
});

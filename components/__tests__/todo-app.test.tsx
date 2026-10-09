import { describe, it, expect, beforeEach, vi, type Mock } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getFunctionName } from "convex/server";
import { useQuery, useMutation } from "convex/react";
import { TodoApp } from "../todo-app";
import { clerkMockState } from "../../tests/mocks/clerk";

// The component subscribes directly to Convex via useQuery/useMutation.
// We mock convex/react so we can drive query results and assert mutation calls.
vi.mock("convex/react", () => ({
  useQuery: vi.fn(),
  useMutation: vi.fn(),
}));

const mockUseQuery = useQuery as unknown as Mock;
const mockUseMutation = useMutation as unknown as Mock;

type TestList = { id: string; title: string };
type TestItem = { id: string; title: string; completed: boolean };

const mutationFn = vi.fn().mockResolvedValue({ id: "list-new" });

function configureQueries(opts: {
  lists?: TestList[] | undefined;
  items?: TestItem[] | undefined;
  capabilities?: string[] | undefined;
}) {
  const capabilities =
    "capabilities" in opts ? opts.capabilities : ["todos.write"];
  mockUseQuery.mockImplementation((ref: unknown, args: unknown) => {
    if (args === "skip") return undefined;
    const name = getFunctionName(ref as never);
    if (name === "todos:getTodoLists") return opts.lists;
    if (name === "todos:getTodoItems") return opts.items ?? [];
    if (name === "capabilities:getMyCapabilities") return capabilities;
    return undefined;
  });
}

describe("TodoApp", () => {
  beforeEach(() => {
    clerkMockState.reset();
    mutationFn.mockClear();
    mockUseMutation.mockReturnValue(mutationFn);
    // Default: signed in, one list selected with two items.
    configureQueries({
      lists: [{ id: "list-1", title: "My First List" }],
      items: [
        { id: "item-1", title: "First Task", completed: false },
        { id: "item-2", title: "Second Task", completed: false },
      ],
    });
  });

  describe("Authentication states", () => {
    it("shows sign in message when signed out", () => {
      clerkMockState.setSignedIn(false);
      render(<TodoApp />);
      expect(
        screen.getByText("Please sign in to manage your todo lists."),
      ).toBeInTheDocument();
    });

    it("shows loading state while lists are undefined", () => {
      configureQueries({ lists: undefined });
      render(<TodoApp />);
      expect(screen.getByText("Loading your lists...")).toBeInTheDocument();
    });

    it("displays lists when signed in", () => {
      render(<TodoApp />);
      expect(
        screen.getAllByText("My First List").length,
      ).toBeGreaterThanOrEqual(1);
    });
  });

  describe("List display", () => {
    it("renders the My Lists header", () => {
      render(<TodoApp />);
      expect(screen.getByText("My Lists")).toBeInTheDocument();
    });

    it("shows empty state when there are no lists", () => {
      configureQueries({ lists: [] });
      render(<TodoApp />);
      expect(
        screen.getByText("No lists yet. Create your first list!"),
      ).toBeInTheDocument();
    });

    it("shows the create-list input", () => {
      render(<TodoApp />);
      expect(
        screen.getByPlaceholderText("New list name..."),
      ).toBeInTheDocument();
    });

    it("hides the create-list form without todos.write", () => {
      configureQueries({
        lists: [{ id: "list-1", title: "My First List" }],
        capabilities: [],
      });
      render(<TodoApp />);
      expect(
        screen.queryByPlaceholderText("New list name..."),
      ).not.toBeInTheDocument();
      expect(
        screen.getByText("You don't have permission to create lists."),
      ).toBeInTheDocument();
    });

    it("shows the create-list form for the owner wildcard", () => {
      configureQueries({
        lists: [{ id: "list-1", title: "My First List" }],
        capabilities: ["*"],
      });
      render(<TodoApp />);
      expect(screen.getByPlaceholderText("New list name...")).toBeEnabled();
    });

    it("disables the create-list form while capabilities load", () => {
      configureQueries({
        lists: [{ id: "list-1", title: "My First List" }],
        capabilities: undefined,
      });
      render(<TodoApp />);
      expect(screen.getByPlaceholderText("New list name...")).toBeDisabled();
      expect(screen.getByRole("button", { name: "Create list" })).toBeDisabled();
    });

    it("displays multiple lists in the sidebar", () => {
      configureQueries({
        lists: [
          { id: "list-1", title: "First List" },
          { id: "list-2", title: "Second List" },
        ],
        items: [],
      });
      render(<TodoApp />);
      expect(
        screen.getAllByText("First List").length,
      ).toBeGreaterThanOrEqual(1);
      expect(screen.getByText("Second List")).toBeInTheDocument();
    });
  });

  describe("Item display", () => {
    it("displays items for the auto-selected list", () => {
      render(<TodoApp />);
      expect(screen.getByText("First Task")).toBeInTheDocument();
      expect(screen.getByText("Second Task")).toBeInTheDocument();
    });

    it("shows the completion badge with the correct count", () => {
      render(<TodoApp />);
      expect(screen.getByText("0 / 2 completed")).toBeInTheDocument();
    });

    it("shows the task input when a list is selected", () => {
      render(<TodoApp />);
      expect(
        screen.getByPlaceholderText("Add a new task..."),
      ).toBeInTheDocument();
    });

    it("shows empty state when the selected list has no items", () => {
      configureQueries({
        lists: [{ id: "list-1", title: "My First List" }],
        items: [],
      });
      render(<TodoApp />);
      expect(
        screen.getByText("No tasks yet. Add your first task above!"),
      ).toBeInTheDocument();
    });

    it("renders checkboxes and reorder buttons", () => {
      render(<TodoApp />);
      expect(screen.getAllByRole("checkbox").length).toBeGreaterThan(0);
      expect(screen.getAllByRole("button").length).toBeGreaterThan(3);
    });
  });

  describe("Mutations", () => {
    it("allows typing in the new task input", async () => {
      const user = userEvent.setup();
      render(<TodoApp />);
      const input = screen.getByPlaceholderText("Add a new task...");
      await user.type(input, "New Task");
      expect(input).toHaveValue("New Task");
    });

    it("calls the create-item mutation on submit", async () => {
      const user = userEvent.setup();
      render(<TodoApp />);
      await user.type(
        screen.getByPlaceholderText("Add a new task..."),
        "New Task",
      );
      await user.click(screen.getByRole("button", { name: "Add" }));
      expect(mutationFn).toHaveBeenCalledWith(
        expect.objectContaining({ title: "New Task" }),
      );
    });

    it("calls the create-list mutation on submit", async () => {
      const user = userEvent.setup();
      render(<TodoApp />);
      await user.type(
        screen.getByPlaceholderText("New list name..."),
        "Groceries",
      );
      await user.click(screen.getByRole("button", { name: "Create list" }));
      expect(mutationFn).toHaveBeenCalledWith({ title: "Groceries" });
    });

    it("calls the update mutation when a checkbox is toggled", async () => {
      const user = userEvent.setup();
      render(<TodoApp />);
      await user.click(screen.getAllByRole("checkbox")[0]);
      expect(mutationFn).toHaveBeenCalledWith(
        expect.objectContaining({ completed: true }),
      );
    });
  });
});

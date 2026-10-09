import { describe, it, expect, beforeEach, afterEach, vi, type Mock } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useConvex, useConvexAuth, useQuery } from "convex/react";
import { z } from "zod/v4";

import { AgentToolsProvider } from "@/components/agent-tools-provider";
import {
  createAgentToolRegistry,
  defineAgentTool,
} from "@/lib/agent-tools/registry";
import { createWebMcpTransport } from "@/lib/agent-tools/webmcp-transport";
import {
  installFakeModelContext,
  type FakeModelContext,
} from "@/tests/mocks/model-context";

vi.mock("convex/react", () => ({
  useConvex: vi.fn(),
  useConvexAuth: vi.fn(),
  useQuery: vi.fn(),
}));

const client = {
  query: vi.fn().mockResolvedValue([]),
  mutation: vi.fn().mockResolvedValue(null),
};

const registry = createAgentToolRegistry([
  defineAgentTool({
    name: "list_things",
    description: "List things",
    input: z.object({}),
    capability: null,
    destructive: false,
    readOnly: true,
    run: (c) => c.query("things:list" as never, {}),
  }),
  defineAgentTool({
    name: "delete_thing",
    title: "Delete thing",
    description: "Delete a thing",
    input: z.object({ id: z.string() }),
    capability: "things.write",
    destructive: true,
    run: (c, args) => c.mutation("things:delete" as never, args as never),
  }),
]);

let auth = { isAuthenticated: true, isLoading: false };
let capabilities: string[] | undefined = ["agent.access", "things.write"];
let modelContext: FakeModelContext;
let restore: () => void;

function renderProvider(): ReturnType<typeof render> {
  return render(
    <AgentToolsProvider
      registry={registry}
      transport={createWebMcpTransport({ loadPolyfill: async () => {} })}
    >
      <p>page</p>
    </AgentToolsProvider>,
  );
}

async function expectRegistered(names: string[]): Promise<void> {
  await waitFor(() => expect(modelContext.names()).toEqual(names));
}

type Outcome = { value?: unknown; error?: unknown };

/** Starts an agent call and records how it settles. */
function startCall(
  name: string,
  input: unknown,
  signal?: AbortSignal,
): Promise<Outcome> {
  let outcome: Promise<Outcome> = Promise.resolve({});
  act(() => {
    outcome = modelContext.call(name, input, signal).then(
      (value) => ({ value }),
      (error: unknown) => ({ error }),
    );
  });
  return outcome;
}

describe("AgentToolsProvider", () => {
  beforeEach(() => {
    ({ modelContext, restore } = installFakeModelContext());
    auth = { isAuthenticated: true, isLoading: false };
    capabilities = ["agent.access", "things.write"];
    (useConvex as Mock).mockReturnValue(client);
    (useConvexAuth as Mock).mockImplementation(() => auth);
    (useQuery as Mock).mockImplementation((_ref: unknown, args: unknown) =>
      args === "skip" ? undefined : capabilities,
    );
    client.mutation.mockClear();
  });

  afterEach(() => restore());

  it("renders its children", () => {
    renderProvider();
    expect(screen.getByText("page")).toBeInTheDocument();
  });

  it("registers the tools the caller's capabilities allow", async () => {
    renderProvider();
    await expectRegistered(["delete_thing", "list_things"]);
  });

  it("registers nothing without agent.access", async () => {
    capabilities = ["things.write"];
    renderProvider();
    await act(async () => {});
    expect(modelContext.registerTool).not.toHaveBeenCalled();
  });

  it("registers nothing while capabilities are loading", async () => {
    capabilities = undefined;
    renderProvider();
    await act(async () => {});
    expect(modelContext.registerTool).not.toHaveBeenCalled();
  });

  it("re-registers when capabilities change", async () => {
    const { rerender } = renderProvider();
    await expectRegistered(["delete_thing", "list_things"]);

    capabilities = ["agent.access"];
    rerender(
      <AgentToolsProvider
        registry={registry}
        transport={createWebMcpTransport({ loadPolyfill: async () => {} })}
      />,
    );
    await expectRegistered(["list_things"]);
  });

  it("unregisters everything when the user signs out", async () => {
    const { rerender } = renderProvider();
    await expectRegistered(["delete_thing", "list_things"]);

    auth = { isAuthenticated: false, isLoading: false };
    rerender(<AgentToolsProvider registry={registry} />);
    await expectRegistered([]);
  });

  it("reports a transport that fails to connect", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const loadFailure = new Error("chunk failed to load");
    render(
      <AgentToolsProvider
        registry={registry}
        transport={{
          id: "broken",
          connect: () => Promise.reject(loadFailure),
          register: vi.fn(),
        }}
      />,
    );
    await waitFor(() =>
      expect(error).toHaveBeenCalledWith(
        "Failed to connect agent tools via broken",
        loadFailure,
      ),
    );
    error.mockRestore();
  });

  it("unregisters everything on unmount", async () => {
    const { unmount } = renderProvider();
    await expectRegistered(["delete_thing", "list_things"]);
    unmount();
    expect(modelContext.names()).toEqual([]);
  });

  describe("destructive tools", () => {
    it("run only after the user allows them", async () => {
      const user = userEvent.setup();
      renderProvider();
      await expectRegistered(["delete_thing", "list_things"]);

      const outcome = startCall("delete_thing", { id: "t1" });
      expect(
        await screen.findByText(/Allow the agent to run .Delete thing.\?/),
      ).toBeInTheDocument();
      expect(screen.getByText(/"id": "t1"/)).toBeInTheDocument();
      expect(client.mutation).not.toHaveBeenCalled();

      await user.click(screen.getByRole("button", { name: "Allow" }));
      expect((await outcome).error).toBeUndefined();
      expect(client.mutation).toHaveBeenCalledWith("things:delete", {
        id: "t1",
      });
      await waitFor(() =>
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
      );
    });

    it("do not run when the user denies them", async () => {
      const user = userEvent.setup();
      renderProvider();
      await expectRegistered(["delete_thing", "list_things"]);

      const outcome = startCall("delete_thing", { id: "t1" });
      await user.click(await screen.findByRole("button", { name: "Deny" }));
      expect(String((await outcome).error)).toMatch(/declined/);
      expect(client.mutation).not.toHaveBeenCalled();
    });

    it("ask about queued calls one at a time, each with its own args", async () => {
      const user = userEvent.setup();
      renderProvider();
      await expectRegistered(["delete_thing", "list_things"]);

      const first = startCall("delete_thing", { id: "t1" });
      const second = startCall("delete_thing", { id: "t2" });
      expect(await screen.findByText(/"id": "t1"/)).toBeInTheDocument();
      expect(screen.queryByText(/"id": "t2"/)).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Allow" }));
      expect((await first).error).toBeUndefined();
      expect(client.mutation).toHaveBeenCalledTimes(1);
      expect(client.mutation).toHaveBeenCalledWith("things:delete", {
        id: "t1",
      });

      expect(await screen.findByText(/"id": "t2"/)).toBeInTheDocument();
      expect(screen.queryByText(/"id": "t1"/)).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Deny" }));
      expect(String((await second).error)).toMatch(/declined/);
      expect(client.mutation).toHaveBeenCalledTimes(1);
      await waitFor(() =>
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
      );
    });

    it("drop a queued call the agent cancels without touching the open prompt", async () => {
      const user = userEvent.setup();
      renderProvider();
      await expectRegistered(["delete_thing", "list_things"]);

      const first = startCall("delete_thing", { id: "t1" });
      const queued = new AbortController();
      const second = startCall("delete_thing", { id: "t2" }, queued.signal);
      expect(await screen.findByText(/"id": "t1"/)).toBeInTheDocument();

      act(() => queued.abort());
      expect((await second).error).toBeDefined();
      expect(screen.getByText(/"id": "t1"/)).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Allow" }));
      expect((await first).error).toBeUndefined();
      await waitFor(() =>
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
      );
      expect(client.mutation).toHaveBeenCalledTimes(1);
      expect(client.mutation).toHaveBeenCalledWith("things:delete", {
        id: "t1",
      });
    });

    it("close the prompt when the agent cancels the call", async () => {
      renderProvider();
      await expectRegistered(["delete_thing", "list_things"]);

      const call = new AbortController();
      const outcome = startCall("delete_thing", { id: "t1" }, call.signal);
      await screen.findByRole("alertdialog");
      act(() => call.abort());
      expect((await outcome).error).toBeDefined();
      await waitFor(() =>
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
      );
      expect(client.mutation).not.toHaveBeenCalled();
    });

    it("close the prompt when the user signs out mid-confirmation", async () => {
      const { rerender } = renderProvider();
      await expectRegistered(["delete_thing", "list_things"]);

      const outcome = startCall("delete_thing", { id: "t1" });
      await screen.findByRole("alertdialog");

      auth = { isAuthenticated: false, isLoading: false };
      rerender(<AgentToolsProvider registry={registry} />);
      expect((await outcome).error).toBeDefined();
      await waitFor(() =>
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
      );
      expect(client.mutation).not.toHaveBeenCalled();
    });
  });
});

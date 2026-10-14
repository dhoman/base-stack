// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { afterEach, describe, expect, it, vi } from "vitest";
import { convexTest } from "convex-test";
import { api, internal } from "../_generated/api";
import schema from "../schema";
import { capabilitiesConfig } from "../capabilities.config";
import {
  MAX_ACTIVE_GRANTS,
  MAX_ROLE_ASSIGNMENTS,
  OWNER_ROLE,
  allows,
  isGrantActive,
  resolveCapabilities,
  type CapabilitiesConfig,
  type Grant,
} from "../lib/capabilities";

// Negated patterns instead of extglobs: Vite 8 matches nothing for `!(...)`.
const modules = import.meta.glob(["../**/*.*s", "!../**/*.*.*s"]);

const NOW = Date.parse("2026-10-09T12:00:00.000Z");
const PAST = "2026-10-08T12:00:00.000Z";
const FUTURE = "2026-10-10T12:00:00.000Z";

const config: CapabilitiesConfig = {
  roles: {
    owner: ["*"],
    member: ["todos.write"],
    viewer: [],
  },
  defaultRole: "member",
  plans: {},
};

function grant(overrides: Partial<Grant> = {}): Grant {
  return {
    capability: "agent.access",
    expires_at: null,
    revoked_at: null,
    ...overrides,
  };
}

describe("resolveCapabilities", () => {
  it("gives a subject with no assignment the default role", () => {
    expect(
      resolveCapabilities({ roles: [], grants: [], config, now: NOW }),
    ).toEqual(["todos.write"]);
  });

  it("gives nothing by default when defaultRole is null", () => {
    expect(
      resolveCapabilities({
        roles: [],
        grants: [],
        config: { ...config, defaultRole: null },
        now: NOW,
      }),
    ).toEqual([]);
  });

  it("uses assigned roles instead of the default role", () => {
    expect(
      resolveCapabilities({ roles: ["viewer"], grants: [], config, now: NOW }),
    ).toEqual([]);
  });

  it("unions multiple roles", () => {
    expect(
      resolveCapabilities({
        roles: ["viewer", "member"],
        grants: [],
        config,
        now: NOW,
      }),
    ).toEqual(["todos.write"]);
  });

  it("grants nothing for a role missing from the config", () => {
    expect(
      resolveCapabilities({ roles: ["admin"], grants: [], config, now: NOW }),
    ).toEqual([]);
  });

  it("treats inherited object properties as unknown roles", () => {
    expect(
      resolveCapabilities({
        roles: ["toString", "constructor", "__proto__"],
        grants: [],
        config,
        now: NOW,
      }),
    ).toEqual([]);
  });

  it("adds active grants and drops expired or revoked ones", () => {
    expect(
      resolveCapabilities({
        roles: ["viewer"],
        grants: [
          grant({ capability: "agent.access", expires_at: FUTURE }),
          grant({ capability: "reports.read", expires_at: PAST }),
          grant({ capability: "billing.manage", revoked_at: PAST }),
        ],
        config,
        now: NOW,
      }),
    ).toEqual(["agent.access"]);
  });
});

describe("isGrantActive", () => {
  it("treats a grant without expiry as active", () => {
    expect(isGrantActive(grant(), NOW)).toBe(true);
  });

  it("treats a grant expiring exactly now as expired", () => {
    expect(
      isGrantActive(grant({ expires_at: new Date(NOW).toISOString() }), NOW),
    ).toBe(false);
  });

  it("fails closed on an unparseable expiry", () => {
    expect(isGrantActive(grant({ expires_at: "soon" }), NOW)).toBe(false);
  });
});

describe("allows", () => {
  it("matches an exact capability", () => {
    expect(allows(["todos.write"], "todos.write")).toBe(true);
    expect(allows(["todos.write"], "todos.delete")).toBe(false);
  });

  it("lets the wildcard allow any capability", () => {
    expect(allows(["*"], "anything.at_all")).toBe(true);
  });

  it("denies everything for an empty list", () => {
    expect(allows([], "todos.write")).toBe(false);
  });
});

describe("capabilities.config", () => {
  it("defines the default role and an owner role with the wildcard", () => {
    const { roles, defaultRole } = capabilitiesConfig as CapabilitiesConfig;
    if (defaultRole !== null) {
      expect(roles).toHaveProperty(defaultRole);
    }
    expect(roles[OWNER_ROLE]).toContain("*");
  });
});

describe("Convex functions", () => {
  const USER = "user_alice";

  function setup(): ReturnType<typeof convexTest> {
    return convexTest(schema, modules);
  }

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns no capabilities to an unauthenticated caller", async () => {
    const t = setup();
    expect(await t.query(api.capabilities.getMyCapabilities, {})).toEqual([]);
  });

  it("rejects an unauthenticated createTodoList", async () => {
    const t = setup();
    await expect(
      t.mutation(api.todos.createTodoList, { title: "Nope" }),
    ).rejects.toThrow();
  });

  it("lets a user with the default role create a list", async () => {
    const t = setup().withIdentity({ subject: USER });
    expect(await t.query(api.capabilities.getMyCapabilities, {})).toEqual([
      "agent.access",
      "todos.write",
    ]);
    const list = await t.mutation(api.todos.createTodoList, { title: "Mine" });
    expect(list.owner_id).toBe(USER);
  });

  it("fails closed for a role without todos.write", async () => {
    const t = setup();
    await t.mutation(internal.capabilities.grantRole, {
      subjectId: USER,
      role: "viewer",
    });
    const asUser = t.withIdentity({ subject: USER });
    await expect(
      asUser.mutation(api.todos.createTodoList, { title: "Blocked" }),
    ).rejects.toThrow(/FORBIDDEN/);
    const lists = await t.run((ctx) =>
      ctx.db.query("demo_todo_lists").collect(),
    );
    expect(lists).toHaveLength(0);
  });

  it("honors an active grant and ignores an expired one", async () => {
    const t = setup();
    await t.mutation(internal.capabilities.grantRole, {
      subjectId: USER,
      role: "viewer",
    });
    const grantId = await t.run((ctx) =>
      ctx.db.insert("entitlement_grants", {
        subject_type: "user",
        subject_id: USER,
        capability: "todos.write",
        source: "manual",
        source_ref: null,
        expires_at: new Date(Date.now() + 60_000).toISOString(),
        revoked_at: null,
        created_at: new Date().toISOString(),
      }),
    );
    const asUser = t.withIdentity({ subject: USER });
    await asUser.mutation(api.todos.createTodoList, { title: "Granted" });

    await t.run((ctx) =>
      ctx.db.patch(grantId, {
        expires_at: new Date(Date.now() - 60_000).toISOString(),
      }),
    );
    await expect(
      asUser.mutation(api.todos.createTodoList, { title: "Expired" }),
    ).rejects.toThrow(/FORBIDDEN/);
  });

  it("does not leak another subject's grants", async () => {
    const t = setup();
    await t.mutation(internal.capabilities.grantRole, {
      subjectId: "user_bob",
      role: "owner",
    });
    const asAlice = t.withIdentity({ subject: USER });
    expect(await asAlice.query(api.capabilities.getMyCapabilities, {})).toEqual(
      ["agent.access", "todos.write"],
    );
  });

  it("grants and revokes the owner role idempotently", async () => {
    const t = setup();
    const args = { subjectId: USER, role: OWNER_ROLE };
    await t.mutation(internal.capabilities.grantRole, args);
    await t.mutation(internal.capabilities.grantRole, args);
    const asUser = t.withIdentity({ subject: USER });
    expect(await asUser.query(api.capabilities.getMyCapabilities, {})).toEqual([
      "*",
    ]);

    expect(await t.mutation(internal.capabilities.revokeRole, args)).toBe(true);
    expect(await t.mutation(internal.capabilities.revokeRole, args)).toBe(
      false,
    );
    expect(await asUser.query(api.capabilities.getMyCapabilities, {})).toEqual([
      "agent.access",
      "todos.write",
    ]);
  });

  it("rejects a role that is not in the config", async () => {
    const t = setup();
    await expect(
      t.mutation(internal.capabilities.grantRole, {
        subjectId: USER,
        role: "superuser",
      }),
    ).rejects.toThrow(/Unknown role/);
  });

  it("rejects inherited property names as roles", async () => {
    const t = setup();
    for (const role of ["toString", "constructor", "__proto__"]) {
      await expect(
        t.mutation(internal.capabilities.grantRole, { subjectId: USER, role }),
      ).rejects.toThrow(/Unknown role/);
    }
    const assignments = await t.run((ctx) =>
      ctx.db.query("role_assignments").collect(),
    );
    expect(assignments).toHaveLength(0);
  });

  it("fails closed, without throwing, on a stored inherited role name", async () => {
    const t = setup();
    await t.run((ctx) =>
      ctx.db.insert("role_assignments", {
        subject_type: "user",
        subject_id: USER,
        role: "toString",
        granted_by: "test",
        created_at: new Date().toISOString(),
      }),
    );
    const asUser = t.withIdentity({ subject: USER });
    expect(await asUser.query(api.capabilities.getMyCapabilities, {})).toEqual(
      [],
    );
    await expect(
      asUser.mutation(api.todos.createTodoList, { title: "Nope" }),
    ).rejects.toThrow(/FORBIDDEN/);
  });

  it("assigns owner from OWNER_CLERK_USER_IDS on webhook upsert", async () => {
    vi.stubEnv("OWNER_CLERK_USER_IDS", " user_zed , user_alice ");
    const t = setup();
    for (const clerkUserId of [USER, "user_bob"]) {
      await t.mutation(internal.users.upsertFromClerk, {
        clerkUserId,
        email: null,
        name: null,
      });
    }
    // A repeat upsert (user.updated) must not duplicate the assignment.
    await t.mutation(internal.users.upsertFromClerk, {
      clerkUserId: USER,
      email: "alice@example.com",
      name: null,
    });

    const assignments = await t.run((ctx) =>
      ctx.db.query("role_assignments").collect(),
    );
    expect(assignments).toHaveLength(1);
    expect(assignments[0]).toMatchObject({
      subject_id: USER,
      role: OWNER_ROLE,
      granted_by: "env:OWNER_CLERK_USER_IDS",
    });
  });

  it("skips revoked grants and fails loudly past the active-grant bound", async () => {
    const t = setup();
    await t.mutation(internal.capabilities.grantRole, {
      subjectId: USER,
      role: "viewer",
    });
    const insertGrants = (count: number, revokedAt: string | null): Promise<void> =>
      t.run(async (ctx) => {
        for (let i = 0; i < count; i++) {
          await ctx.db.insert("entitlement_grants", {
            subject_type: "user",
            subject_id: USER,
            capability: revokedAt === null ? `extra.cap${i}` : "todos.write",
            source: "manual",
            source_ref: null,
            expires_at: null,
            revoked_at: revokedAt,
            created_at: new Date().toISOString(),
          });
        }
      });
    const asUser = t.withIdentity({ subject: USER });

    // Revoked history does not count toward the bound or grant anything.
    await insertGrants(MAX_ACTIVE_GRANTS + 5, new Date().toISOString());
    await insertGrants(MAX_ACTIVE_GRANTS, null);
    const capabilities = await asUser.query(api.capabilities.getMyCapabilities, {});
    expect(capabilities).toHaveLength(MAX_ACTIVE_GRANTS);
    expect(capabilities).not.toContain("todos.write");

    await insertGrants(1, null);
    await expect(
      asUser.query(api.capabilities.getMyCapabilities, {}),
    ).rejects.toThrow(/unrevoked grants/);
  });

  it("reads up to the role-assignment bound and fails loudly past it", async () => {
    const t = setup();
    // Inserted directly: grantRole keeps one row per role, so it cannot
    // reach the bound.
    const insertAssignments = (roles: string[]): Promise<void> =>
      t.run(async (ctx) => {
        for (const role of roles) {
          await ctx.db.insert("role_assignments", {
            subject_type: "user",
            subject_id: USER,
            role,
            granted_by: "test",
            created_at: new Date().toISOString(),
          });
        }
      });
    const asUser = t.withIdentity({ subject: USER });

    await insertAssignments([
      "member",
      ...Array.from({ length: MAX_ROLE_ASSIGNMENTS - 1 }, () => "viewer"),
    ]);
    expect(
      await asUser.query(api.capabilities.getMyCapabilities, {}),
    ).toContain("todos.write");

    await insertAssignments(["viewer"]);
    await expect(
      asUser.query(api.capabilities.getMyCapabilities, {}),
    ).rejects.toThrow(/role assignments/);
  });
});

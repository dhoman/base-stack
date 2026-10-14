// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { afterEach, describe, expect, it, vi } from "vitest";
import { convexTest } from "convex-test";
import schema from "../schema";
import {
  getIdentity,
  getProfile,
  requireIdentity,
  requireProfile,
  requireServiceKey,
} from "../lib/auth";

// Negated patterns instead of extglobs: Vite 8 matches nothing for `!(...)`.
const modules = import.meta.glob(["../**/*.*s", "!../**/*.*.*s"]);

const USER = "user_auth_test";
const NOW = "2026-10-14T12:00:00.000Z";

function setup(): ReturnType<typeof convexTest> {
  return convexTest(schema, modules);
}

describe("identity", () => {
  it("returns null when signed out and the identity when signed in", async () => {
    const t = setup();
    expect(await t.run((ctx) => getIdentity(ctx))).toBeNull();
    const identity = await t
      .withIdentity({ subject: USER })
      .run((ctx) => getIdentity(ctx));
    expect(identity?.subject).toBe(USER);
  });

  it("requireIdentity throws when signed out", async () => {
    await expect(setup().run((ctx) => requireIdentity(ctx))).rejects.toThrow(
      "Not authenticated",
    );
  });
});

describe("profiles", () => {
  it("getProfile returns null when signed out or before the profile exists", async () => {
    const t = setup();
    expect(await t.run((ctx) => getProfile(ctx))).toBeNull();
    expect(
      await t.withIdentity({ subject: USER }).run((ctx) => getProfile(ctx)),
    ).toBeNull();
  });

  it("returns the caller's own profile", async () => {
    const t = setup();
    await t.run(async (ctx) => {
      for (const clerkUserId of ["user_other", USER]) {
        await ctx.db.insert("profiles", {
          clerk_user_id: clerkUserId,
          email: null,
          name: null,
          created_at: NOW,
          updated_at: NOW,
        });
      }
    });
    const asUser = t.withIdentity({ subject: USER });
    expect((await asUser.run((ctx) => getProfile(ctx)))?.clerk_user_id).toBe(
      USER,
    );
    expect(
      (await asUser.run((ctx) => requireProfile(ctx))).clerk_user_id,
    ).toBe(USER);
  });

  it("requireProfile distinguishes signed out from a missing profile", async () => {
    const t = setup();
    await expect(t.run((ctx) => requireProfile(ctx))).rejects.toThrow(
      "Not authenticated",
    );
    await expect(
      t.withIdentity({ subject: USER }).run((ctx) => requireProfile(ctx)),
    ).rejects.toThrow("Profile not found");
  });
});

describe("requireServiceKey", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rejects every key when SERVICE_API_KEY is unset", () => {
    vi.stubEnv("SERVICE_API_KEY", "");
    expect(() => requireServiceKey("")).toThrow("Invalid service key");
    expect(() => requireServiceKey("anything")).toThrow("Invalid service key");
  });

  it("accepts only the configured key", () => {
    vi.stubEnv("SERVICE_API_KEY", "secret-value");
    expect(() => requireServiceKey("secret-value")).not.toThrow();
    expect(() => requireServiceKey("secret-valuf")).toThrow("Invalid service key");
    expect(() => requireServiceKey("secret-valu")).toThrow("Invalid service key");
    expect(() => requireServiceKey("secret-value2")).toThrow(
      "Invalid service key",
    );
  });
});

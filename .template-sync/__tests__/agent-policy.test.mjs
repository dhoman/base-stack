// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { hash, listFiles, syncAgentPolicy } from "../scripts/sync-agent-policy.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
let sandbox;
let source;
let destination;

/** @param {string} base @param {string} file @param {string} content @returns {void} */
function write(base, file, content) {
  fs.mkdirSync(path.dirname(path.join(base, file)), { recursive: true });
  fs.writeFileSync(path.join(base, file), content);
}

/** @returns {void} */
function lockSource() {
  const skills = {};
  for (const name of fs.readdirSync(path.join(source, ".agents/skills"))) {
    const prefix = `.agents/skills/${name}/`;
    skills[name] = { path: name, files: {}, modes: {} };
    for (const file of listFiles(source, prefix.slice(0, -1))) {
      skills[name].files[file.slice(prefix.length)] = hash(fs.readFileSync(path.join(source, file)));
      skills[name].modes[file.slice(prefix.length)] = fs.statSync(path.join(source, file)).mode & 0o777;
    }
  }
  write(source, ".agent-policy/sources.lock.json", JSON.stringify({ version: 1, repository: "example/skills", commit: "a".repeat(40), skills }));
}

/** @returns {Record<string, string>} */
function snapshot() {
  return Object.fromEntries(fs.readdirSync(destination).flatMap((name) => {
    const full = path.join(destination, name);
    const files = fs.statSync(full).isDirectory() ? listFiles(destination, name) : [name];
    return files.map((file) => [file, fs.readFileSync(path.join(destination, file), "utf8")]);
  }));
}

/** @param {object} options @returns {string[]} */
function sync(options = {}) { return syncAgentPolicy({ source, destination, ...options }); }

beforeEach(() => {
  sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "agent-policy-"));
  source = path.join(sandbox, "source");
  destination = path.join(sandbox, "destination");
  fs.mkdirSync(destination);
  write(source, ".agent-policy/common.md", "## Shared workflow\nUse repository unslop.\n");
  write(source, ".agent-policy/base-stack.md", "## Stack conventions\nUse Convex.\n");
  write(source, ".agents/skills/unslop/SKILL.md", "---\nname: unslop\ndescription: Write clearly.\n---\nUpstream text.\n");
  write(source, ".agents/skills/unslop/scripts/check.sh", "#!/bin/sh\necho check\n");
  fs.chmodSync(path.join(source, ".agents/skills/unslop/scripts/check.sh"), 0o755);
  lockSource();
});

afterEach(() => fs.rmSync(sandbox, { recursive: true, force: true }));

describe("shared agent instructions", () => {
  it("requires explicit initialization and supports a read-only migration preview", () => {
    expect(() => sync()).toThrow("--migrate");
    expect(sync({ migrate: true, check: true })).toContain("AGENTS.md");
    expect(snapshot()).toEqual({});
  });

  it.each([
    ["Stonks", "Use requireIdentity / requireAdmin in convex/lib/auth.ts.\n", "<!-- TRIGGER.DEV SKILLS START -->\nRead trigger-authoring-tasks.\n<!-- TRIGGER.DEV SKILLS END -->\n"],
    ["Eunomia", "Orchestration lives in convex/orchestration/ and convex/specialists/.\n", "Read docs/agent-architecture.md.\n"],
  ])("preserves %s app instructions and tool-generated blocks exactly", (name, app, claude) => {
    const convex = "<!-- convex-ai-start -->\r\nRead convex/_generated/ai/guidelines.md.\r\n<!-- convex-ai-end -->\r\n";
    const original = `# ${name}\n${app}${convex}`;
    write(destination, "AGENTS.md", original);
    write(destination, "CLAUDE.md", original + claude);
    write(destination, ".agents/skills/convex/SKILL.md", "App-owned Convex skill");
    write(destination, ".claude/skills/trigger-authoring-tasks/SKILL.md", "App-owned Trigger skill");
    write(destination, "skills-lock.json", '{"version":1,"skills":{"convex":{"computedHash":"app"}}}');
    sync({ migrate: true });
    const first = snapshot();
    expect(first["AGENTS.md"].endsWith(original)).toBe(true);
    expect(first["CLAUDE.md"].endsWith(original + claude)).toBe(true);
    expect(first[".agents/skills/convex/SKILL.md"]).toBe("App-owned Convex skill");
    expect(first[".claude/skills/trigger-authoring-tasks/SKILL.md"]).toBe("App-owned Trigger skill");
    expect(first["skills-lock.json"]).toBe('{"version":1,"skills":{"convex":{"computedHash":"app"}}}');
    expect(sync()).toEqual([]);
    expect(snapshot()).toEqual(first);
  });

  it("updates shared policy while preserving later app edits and agent-specific additions", () => {
    sync({ migrate: true });
    fs.appendFileSync(path.join(destination, "AGENTS.md"), "\nLocal exception.\n");
    fs.appendFileSync(path.join(destination, "CLAUDE.md"), "\nClaude-specific rule.\n");
    write(source, ".agent-policy/common.md", "## Shared workflow v2\nUpdated instruction.\n");
    sync();
    const files = snapshot();
    expect(files["AGENTS.md"]).toContain("Shared workflow v2");
    expect(files["AGENTS.md"].endsWith("Local exception.\n")).toBe(true);
    expect(files["CLAUDE.md"].endsWith("Claude-specific rule.\n")).toBe(true);
  });

  it.each([
    (text) => text.replace("Use repository unslop.", "Custom shared block."),
    (text) => text.replace("<!-- managed:common:end -->", ""),
    (text) => text + "\n<!-- managed:common:start -->\nExtra\n<!-- managed:common:end -->",
    (text) => text.replace(/<!-- managed:common:start -->[\s\S]*?<!-- managed:common:end -->/, ""),
    (text) => text.replace("<!-- managed:common:start -->", "<!-- managed:common:START -->"),
  ])("rejects edited, deleted, duplicate, and malformed blocks without partial writes", (edit) => {
    sync({ migrate: true });
    const original = fs.readFileSync(path.join(destination, "AGENTS.md"), "utf8");
    write(destination, "AGENTS.md", edit(original));
    const before = snapshot();
    expect(() => sync()).toThrow();
    expect(snapshot()).toEqual(before);
  });

  it("refuses to adopt untracked markers even with migration enabled", () => {
    write(destination, "AGENTS.md", "<!-- managed:common:start -->\nUnknown\n<!-- managed:common:end -->");
    expect(() => sync({ migrate: true })).toThrow("Untracked managed block");
  });

  it("can switch profiles without removing app-owned text", () => {
    write(destination, "AGENTS.md", "# App\nUse any language.\n");
    sync({ migrate: true });
    sync({ profile: "agents-only" });
    expect(snapshot()["AGENTS.md"]).not.toContain("Stack conventions");
    expect(snapshot()["AGENTS.md"]).toContain("Use any language.");
    expect(fs.existsSync(path.join(destination, ".agent-policy/base-stack.md"))).toBe(false);
    sync({ profile: "base-stack" });
    expect(snapshot()["AGENTS.md"]).toContain("Stack conventions");
    expect(snapshot()["AGENTS.md"].indexOf("managed:common:start")).toBeLessThan(snapshot()["AGENTS.md"].indexOf("managed:base-stack:start"));
    expect(sync()).toEqual([]);
  });
});

describe("vendored skill ownership", () => {
  it("copies exact bytes and executable permissions to both agents", () => {
    sync({ migrate: true });
    for (const agent of [".agents", ".claude"]) {
      const target = path.join(destination, `${agent}/skills/unslop/scripts/check.sh`);
      expect(fs.statSync(target).mode & 0o777).toBe(0o755);
      expect(fs.readFileSync(target)).toEqual(fs.readFileSync(path.join(source, ".agents/skills/unslop/scripts/check.sh")));
    }
  });

  it("updates whole owned skills and removes retired support files", () => {
    sync({ migrate: true });
    write(source, ".agents/skills/unslop/SKILL.md", "Updated upstream skill\n");
    fs.unlinkSync(path.join(source, ".agents/skills/unslop/scripts/check.sh"));
    write(source, ".agents/skills/unslop/references/new.md", "New upstream support file\n");
    lockSource();
    sync();
    for (const agent of [".agents", ".claude"]) {
      expect(snapshot()[`${agent}/skills/unslop/SKILL.md`]).toBe("Updated upstream skill\n");
      expect(snapshot()[`${agent}/skills/unslop/references/new.md`]).toBe("New upstream support file\n");
      expect(fs.existsSync(path.join(destination, `${agent}/skills/unslop/scripts/check.sh`))).toBe(false);
    }
    expect(sync()).toEqual([]);
  });

  it("removes a retired owned skill but preserves unrelated skills", () => {
    sync({ migrate: true });
    write(destination, ".agents/skills/app-only/SKILL.md", "Keep me");
    fs.rmSync(path.join(source, ".agents/skills/unslop"), { recursive: true });
    lockSource();
    sync();
    expect(fs.existsSync(path.join(destination, ".agents/skills/unslop/SKILL.md"))).toBe(false);
    expect(snapshot()[".agents/skills/app-only/SKILL.md"]).toBe("Keep me");
    expect(sync()).toEqual([]);
  });

  it("regenerates Base Stack in place after the importer retires a canonical support file", () => {
    syncAgentPolicy({ source, destination: source, migrate: true });
    fs.unlinkSync(path.join(source, ".agents/skills/unslop/scripts/check.sh"));
    lockSource();
    syncAgentPolicy({ source, destination: source });
    expect(fs.existsSync(path.join(source, ".claude/skills/unslop/scripts/check.sh"))).toBe(false);
    expect(syncAgentPolicy({ source, destination: source, check: true })).toEqual([]);
  });

  it.each([".agents", ".claude"])("fails the whole bundle on a local edit in %s", (agent) => {
    sync({ migrate: true });
    write(destination, `${agent}/skills/unslop/SKILL.md`, "Local edit");
    write(source, ".agent-policy/common.md", "New shared policy\n");
    const before = snapshot();
    expect(() => sync()).toThrow("Locally modified managed file");
    expect(snapshot()).toEqual(before);
  });

  it("does not overwrite an existing, different skill during initial migration", () => {
    write(destination, ".claude/skills/unslop/SKILL.md", "Existing local version");
    const before = snapshot();
    expect(() => sync({ migrate: true })).toThrow("Existing file conflicts");
    expect(snapshot()).toEqual(before);
  });

  it("rejects extra files inside an owned skill instead of deleting them", () => {
    sync({ migrate: true });
    write(destination, ".agents/skills/unslop/local.md", "Keep this local edit");
    expect(() => sync()).toThrow("Unmanaged file in shared skill");
  });

  it("rejects deleted owned files instead of silently restoring them", () => {
    sync({ migrate: true });
    fs.unlinkSync(path.join(destination, ".agents/skills/unslop/SKILL.md"));
    const before = snapshot();
    expect(() => sync()).toThrow("Locally modified managed file");
    expect(snapshot()).toEqual(before);
  });

  it("rejects unexpected source bytes and source support files", () => {
    write(source, ".agents/skills/unslop/SKILL.md", "Edited vendor file");
    expect(() => sync({ migrate: true })).toThrow("differs from lock");
    lockSource();
    write(source, ".agents/skills/unslop/extra.md", "Untracked support file");
    expect(() => sync({ migrate: true })).toThrow("file set differs from lock");
    expect(snapshot()).toEqual({});
  });

  it("rejects symlinks so a repo-local unslop cannot write through to a global skill", () => {
    const global = path.join(sandbox, "global-unslop");
    fs.mkdirSync(global);
    write(global, "SKILL.md", "Personal unslop");
    fs.mkdirSync(path.join(destination, ".agents/skills"), { recursive: true });
    fs.symlinkSync(global, path.join(destination, ".agents/skills/unslop"));
    expect(() => sync({ migrate: true })).toThrow("symlink");
    expect(fs.readFileSync(path.join(global, "SKILL.md"), "utf8")).toBe("Personal unslop");
    expect(fs.existsSync(path.join(destination, "AGENTS.md"))).toBe(false);
  });

  it("rejects traversal in source references before any write", () => {
    const lock = JSON.parse(fs.readFileSync(path.join(source, ".agent-policy/sources.lock.json"), "utf8"));
    lock.references = { ".agent-policy/upstream/../../../escape": "anything" };
    write(source, ".agent-policy/sources.lock.json", JSON.stringify(lock));
    expect(() => sync({ migrate: true })).toThrow("Invalid managed path");
    expect(snapshot()).toEqual({});
  });
});

describe("template-sync integration", () => {
  it("keeps application rules out of the agents-only profile", () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, ".template-sync/sync-manifest.json"), "utf8"));
    write(source, "application.txt", "Do not copy");
    write(source, "manifest.json", JSON.stringify({ syncRules: [manifest.syncRules[0], { id: "app", source: "application.txt", destination: "application.txt", strategy: "replace" }] }));
    write(source, "repos.json", JSON.stringify({ repositories: [{ repo: "test", profile: "agents-only", agentPolicy: { initialize: true } }] }));
    const args = [path.join(root, ".template-sync/scripts/sync-to-repo.mjs"), source, destination, path.join(source, "manifest.json"), path.join(source, "repos.json"), "test"];
    const output = execFileSync(process.execPath, args, { encoding: "utf8" });
    expect(output).toContain("outside agents-only profile");
    expect(fs.existsSync(path.join(destination, "application.txt"))).toBe(false);
    expect(snapshot()["AGENTS.md"]).not.toContain("Stack conventions");
    const before = snapshot();
    execFileSync(process.execPath, args);
    expect(snapshot()).toEqual(before);
  });

  it("checks the committed Base Stack bundle without changing it", () => {
    expect(syncAgentPolicy({ source: root, destination: root, check: true })).toEqual([]);
  });

  it("triggers distribution and validation for every agent source", () => {
    const workflow = fs.readFileSync(path.join(root, ".github/workflows/template-sync.yml"), "utf8");
    for (const trigger of ["'.agent-policy/**'", "'.agents/skills/**'", "'.claude/skills/**'", "'.greptile/**'", "'AGENTS.md'", "'CLAUDE.md'"]) expect(workflow).toContain(trigger);
    expect(workflow).toContain("npm run agents:check");
    const manifest = JSON.parse(fs.readFileSync(path.join(root, ".template-sync/sync-manifest.json"), "utf8"));
    expect(manifest.syncRules[0].strategy).toBe("managed-agent-policy");
    expect(manifest.syncRules.find((rule) => rule.id === "package-scripts").excludedScripts).toEqual(expect.arrayContaining(["agents:sync", "agents:check", "agents:vendor"]));
  });
});

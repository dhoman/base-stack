// @vitest-environment node
import { afterEach, beforeEach, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const scripts = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../scripts");
const commit = "b".repeat(40);
const names = ["before-and-after", "code-structure", "evidence-driven-testing", "greploop", "greploop-apps", "new-feature", "unslop"];
let sandbox;
let root;
let responses;
let sourceFiles;

/** @param {string} relative @param {string} content @returns {void} */
function write(relative, content) {
  const target = path.join(root, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

/** @returns {import("node:child_process").SpawnSyncReturns<string>} */
function vendor() {
  const fixture = path.join(sandbox, "responses.json");
  fs.writeFileSync(fixture, JSON.stringify(responses));
  return spawnSync(process.execPath, [path.join(root, ".template-sync/scripts/vendor-agent-skills.mjs"), "--ref", commit], {
    encoding: "utf8",
    env: { ...process.env, PATH: `${path.join(sandbox, "bin")}${path.delimiter}${process.env.PATH}`, GH_FIXTURE: fixture },
  });
}

beforeEach(() => {
  sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "vendor-skills-test-"));
  root = path.join(sandbox, "repo");
  for (const name of ["sync-agent-policy.mjs", "vendor-agent-skills.mjs"]) {
    write(`.template-sync/scripts/${name}`, fs.readFileSync(path.join(scripts, name), "utf8"));
  }
  fs.mkdirSync(path.join(sandbox, "bin"));
  const gh = path.join(sandbox, "bin/gh");
  fs.writeFileSync(gh, `#!${process.execPath}\nconst fs = require('node:fs');\nconst responses = JSON.parse(fs.readFileSync(process.env.GH_FIXTURE, 'utf8'));\nconst response = responses[process.argv[3]];\nif (!response) process.exit(1);\nprocess.stdout.write(JSON.stringify(response));\n`);
  fs.chmodSync(gh, 0o755);
  sourceFiles = Object.fromEntries(names.map((name) => [`${name}/SKILL.md`, `---\nname: ${name}\ndescription: Upstream skill.\n---\nUnmodified ${name}.\n`]));
  sourceFiles["unslop/LICENSE"] = "Upstream license\n";
  sourceFiles["unslop/scripts/check.sh"] = "#!/bin/sh\necho upstream\n";
  sourceFiles["AGENTS.md"] = "# Original upstream workflow\n";
  const tree = Object.entries(sourceFiles).map(([file], index) => ({ type: "blob", path: file, sha: String(index), mode: file.endsWith(".sh") ? "100755" : "100644" }));
  responses = { [`repos/michaelshimeles/skills/git/trees/${commit}?recursive=1`]: { tree, truncated: false } };
  tree.forEach((entry) => { responses[`repos/michaelshimeles/skills/git/blobs/${entry.sha}`] = { encoding: "base64", content: Buffer.from(sourceFiles[entry.path]).toString("base64") }; });
});

afterEach(() => fs.rmSync(sandbox, { recursive: true, force: true }));

it("imports unchanged bytes, licenses, modes, and workflow provenance and refuses later local edits", () => {
  expect(vendor().status).toBe(0);
  for (const [file, bytes] of Object.entries(sourceFiles)) {
    const target = file === "AGENTS.md" ? ".agent-policy/upstream/workflow.md" : `.agents/skills/${file}`;
    expect(fs.readFileSync(path.join(root, target), "utf8")).toBe(bytes);
  }
  expect(fs.statSync(path.join(root, ".agents/skills/unslop/scripts/check.sh")).mode & 0o777).toBe(0o755);
  const lock = fs.readFileSync(path.join(root, ".agent-policy/sources.lock.json"), "utf8");
  expect(vendor().status).toBe(0);
  expect(fs.readFileSync(path.join(root, ".agent-policy/sources.lock.json"), "utf8")).toBe(lock);
  write(".agents/skills/unslop/SKILL.md", "Local edit");
  const result = vendor();
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("Local edits");
  expect(fs.readFileSync(path.join(root, ".agents/skills/unslop/SKILL.md"), "utf8")).toBe("Local edit");
});

it("does not partially import a bundle when a late download fails", () => {
  delete responses[`repos/michaelshimeles/skills/git/blobs/${Object.keys(sourceFiles).length - 1}`];
  expect(vendor().status).toBe(1);
  expect(fs.existsSync(path.join(root, ".agents"))).toBe(false);
  expect(fs.existsSync(path.join(root, ".agent-policy"))).toBe(false);
});

it("refuses to write through a skill symlink to a personal copy", () => {
  const global = path.join(sandbox, "personal-unslop");
  fs.mkdirSync(global);
  fs.writeFileSync(path.join(global, "SKILL.md"), "Personal skill");
  fs.mkdirSync(path.join(root, ".agents/skills"), { recursive: true });
  fs.symlinkSync(global, path.join(root, ".agents/skills/unslop"));
  const result = vendor();
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("symlink");
  expect(fs.readFileSync(path.join(global, "SKILL.md"), "utf8")).toBe("Personal skill");
  expect(fs.existsSync(path.join(root, ".agents/skills/before-and-after"))).toBe(false);
});

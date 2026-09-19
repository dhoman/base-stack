#!/usr/bin/env node
// Import exact upstream bytes. Repository workflow adaptations belong in .agent-policy/*.md.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { hash, listFiles, safePath } from "./sync-agent-policy.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const repository = "michaelshimeles/skills";
const names = ["before-and-after", "code-structure", "evidence-driven-testing", "greploop", "greploop-apps", "new-feature", "unslop"];

/** @param {string} endpoint @returns {object} */
function github(endpoint) {
  return JSON.parse(execFileSync("gh", ["api", `repos/${repository}/${endpoint}`], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }));
}

try {
  const { values } = parseArgs({ options: { ref: { type: "string" } } });
  const lockPath = safePath(root, ".agent-policy/sources.lock.json");
  const previous = fs.existsSync(lockPath) ? JSON.parse(fs.readFileSync(lockPath, "utf8")) : null;
  const commit = values.ref ?? previous?.commit;
  if (!/^[0-9a-f]{40}$/.test(commit ?? "")) throw new Error("Use --ref with a full reviewed commit SHA.");
  // Refuse to replace local edits, including extra support files, during updates.
  for (const [relative, digest] of Object.entries(previous?.references ?? {})) {
    if (hash(fs.readFileSync(safePath(root, relative))) !== digest) throw new Error(`Local edits in ${relative}`);
  }
  for (const [name, skill] of Object.entries(previous?.skills ?? {})) {
    const prefix = `.agents/skills/${name}/`;
    if (JSON.stringify(listFiles(root, prefix.slice(0, -1)).sort()) !== JSON.stringify(Object.keys(skill.files).map((file) => prefix + file).sort())) throw new Error(`Local file changes in ${name}`);
    for (const [file, digest] of Object.entries(skill.files)) {
      if (hash(fs.readFileSync(safePath(root, prefix + file))) !== digest) throw new Error(`Local edits in ${name}/${file}`);
    }
  }
  const tree = github(`git/trees/${commit}?recursive=1`);
  if (tree.truncated) throw new Error("Upstream tree is truncated");
  const selected = tree.tree.filter((entry) => names.includes(entry.path.split("/")[0]) || entry.path === "AGENTS.md");
  const files = new Map();
  const lock = { version: 1, repository, commit, references: {}, skills: {} };
  // Download and validate the complete bundle before touching the checkout.
  for (const entry of selected.filter((item) => item.type !== "tree")) {
    if (entry.type !== "blob" || !["100644", "100755"].includes(entry.mode)) throw new Error(`Unsupported upstream entry: ${entry.path}`);
    const blob = github(`git/blobs/${entry.sha}`);
    if (blob.encoding !== "base64") throw new Error(`Unsupported blob encoding: ${entry.path}`);
    const bytes = Buffer.from(blob.content, "base64");
    const relative = entry.path === "AGENTS.md" ? ".agent-policy/upstream/workflow.md" : `.agents/skills/${entry.path}`;
    const mode = entry.mode === "100755" ? 0o755 : 0o644;
    files.set(relative, { bytes, mode });
    if (entry.path === "AGENTS.md") lock.references[relative] = hash(bytes);
    else {
      const [name, ...parts] = entry.path.split("/");
      lock.skills[name] ??= { path: name, files: {}, modes: {} };
      lock.skills[name].files[parts.join("/")] = hash(bytes);
      lock.skills[name].modes[parts.join("/")] = mode;
    }
  }
  for (const name of names) if (!lock.skills[name]?.files["SKILL.md"]) throw new Error(`Missing upstream skill: ${name}`);
  for (const [relative, { bytes }] of files) {
    const [name, ...parts] = relative.replace(/^\.agents\/skills\//, "").split("/");
    const target = safePath(root, relative);
    if (fs.existsSync(target) && !previous?.skills[name]?.files[parts.join("/")] && relative !== ".agent-policy/upstream/workflow.md" && !fs.readFileSync(target).equals(bytes)) throw new Error(`Existing file differs: ${relative}`);
  }
  for (const name of names) {
    for (const relative of listFiles(root, `.agents/skills/${name}`)) {
      const file = relative.slice(`.agents/skills/${name}/`.length);
      if (!files.has(relative) && !previous?.skills[name]?.files[file]) throw new Error(`Untracked skill file: ${relative}`);
    }
  }
  for (const [name, skill] of Object.entries(previous?.skills ?? {})) {
    for (const file of Object.keys(skill.files)) {
      const relative = `.agents/skills/${name}/${file}`;
      if (!files.has(relative)) fs.unlinkSync(safePath(root, relative));
    }
  }
  for (const [relative, { bytes, mode }] of files) {
    const target = safePath(root, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
    fs.chmodSync(target, mode);
  }
  fs.writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`);
  console.log(`Vendored ${names.length} unchanged skills from ${repository}@${commit}. Run npm run agents:sync next.`);
} catch (error) {
  console.error(`Skill import failed: ${error.message}`);
  process.exitCode = 1;
}

#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const STATE = ".agent-policy/state.json";
const LOCK = ".agent-policy/sources.lock.json";
const DOCUMENTS = ["AGENTS.md", "CLAUDE.md"];
const PROFILES = { "agents-only": ["common"], "base-stack": ["common", "base-stack"] };

/** @param {string | Buffer} content @returns {string} */
export function hash(content) {
  return createHash("sha256").update(content).digest("hex");
}

/** Reject traversal and symlinks before reading or writing managed paths.
 * @param {string} root @param {string} relative @returns {string} */
export function safePath(root, relative) {
  if (!relative || path.isAbsolute(relative) || relative.includes("\\") || relative.split("/").some((part) => !part || part === "." || part === "..")) {
    throw new Error(`Invalid managed path: ${relative}`);
  }
  let current = root;
  for (const part of relative.split("/")) {
    current = path.join(current, part);
    try {
      if (fs.lstatSync(current).isSymbolicLink()) throw new Error(`Managed path is a symlink: ${relative}`);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  return current;
}

/** @param {string} root @param {string} relative @returns {Buffer | null} */
function read(root, relative) {
  const target = safePath(root, relative);
  return fs.existsSync(target) ? fs.readFileSync(target) : null;
}

/** @param {string} root @param {string} relative @returns {string[]} */
export function listFiles(root, relative) {
  const target = safePath(root, relative);
  if (!fs.existsSync(target)) return [];
  return fs.readdirSync(target, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap((entry) => {
    const name = `${relative}/${entry.name}`;
    if (entry.isSymbolicLink()) throw new Error(`Managed path is a symlink: ${name}`);
    return entry.isDirectory() ? listFiles(root, name) : [name];
  });
}

/** @param {string} text @returns {Map<string, {start: number, end: number, content: string}>} */
function parseBlocks(text) {
  const blocks = new Map();
  const pattern = /^<!-- managed:([a-z-]+):(start|end) -->\r?$/gm;
  const matches = [...text.matchAll(pattern)];
  if ((text.match(/<!--\s*managed:/g) ?? []).length !== matches.length) {
    throw new Error("Malformed managed marker");
  }
  let open;
  for (const match of matches) {
    const [, id, kind] = match;
    if (id !== "common" && id !== "base-stack") throw new Error(`Unknown managed block: ${id}`);
    if (kind === "start") {
      if (open || blocks.has(id)) throw new Error(`Duplicate or nested managed block: ${id}`);
      open = { id, start: match.index, body: match.index + match[0].length };
    } else {
      if (!open || open.id !== id) throw new Error(`Unmatched managed marker: ${id}`);
      blocks.set(id, { start: open.start, end: match.index + match[0].length, content: text.slice(open.body, match.index) });
      open = undefined;
    }
  }
  if (open) throw new Error(`Missing managed end marker: ${open.id}`);
  return blocks;
}

/** @param {unknown} value @returns {string} */
function json(value) { return `${JSON.stringify(value, null, 2)}\n`; }

/** A planned write (`bytes`) or delete (`bytes: null`). Without `mode`, an existing file keeps its mode.
 * @typedef {{path: string, bytes: Buffer | null, mode?: number}} Change */

/** Write a fully planned set of changes. Paths are re-checked for traversal and symlinks.
 * @param {string} destination @param {Change[]} changes @returns {void} */
export function applyChanges(destination, changes) {
  destination = path.resolve(destination);
  for (const change of changes) {
    const target = safePath(destination, change.path);
    if (change.bytes === null) fs.rmSync(target, { force: true });
    else {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, change.bytes);
      if (change.mode !== undefined) fs.chmodSync(target, change.mode);
    }
  }
}

/** Plan and apply (or, with `check`, only plan) the agent policy bundle.
 * @param {{source: string, destination: string, profile?: string, migrate?: boolean, check?: boolean}} options
 * @returns {string[]} Changed repository-relative paths. */
export function syncAgentPolicy({ check = false, ...options }) {
  const { changes } = planAgentPolicy(options);
  if (!check) applyChanges(options.destination, changes);
  return changes.map((change) => change.path);
}

/** Plan every managed change without writing. Conflicts fail the entire bundle.
 * @param {{source: string, destination: string, profile?: string, migrate?: boolean}} options
 * @returns {{changes: Change[], paths: string[]}} Changes, and every path the bundle owns. */
export function planAgentPolicy({ source, destination, profile = "base-stack", migrate = false }) {
  source = path.resolve(source);
  destination = path.resolve(destination);
  const selected = PROFILES[profile];
  if (!selected) throw new Error(`Unknown agent profile: ${profile}`);
  const stateBytes = read(destination, STATE);
  if (!stateBytes && !migrate) throw new Error("Agent policy is not initialized. Preview and explicitly migrate with --migrate.");
  const previous = stateBytes ? JSON.parse(stateBytes.toString()) : { version: 1, documents: {}, files: {}, skills: [] };
  if (previous.version !== 1 || !previous.documents || !previous.files || !Array.isArray(previous.skills)) throw new Error("Invalid agent policy state");
  const lockBytes = read(source, LOCK);
  if (!lockBytes) throw new Error(`Missing ${LOCK}`);
  const lock = JSON.parse(lockBytes.toString());
  if (lock.version !== 1 || !lock.skills || !/^[0-9a-f]{40}$/.test(lock.commit)) throw new Error("Invalid agent source lock");
  const desired = new Map();
  const modes = new Map();
  desired.set(LOCK, lockBytes);
  const readme = read(source, ".agent-policy/README.md");
  if (readme) desired.set(".agent-policy/README.md", readme);
  for (const id of selected) {
    const relative = `.agent-policy/${id}.md`;
    const bytes = read(source, relative);
    if (!bytes?.length) throw new Error(`Missing or empty policy: ${relative}`);
    desired.set(relative, bytes);
  }
  for (const [relative, digest] of Object.entries(lock.references ?? {})) {
    if (!relative.startsWith(".agent-policy/upstream/")) throw new Error(`Invalid upstream reference: ${relative}`);
    const bytes = read(source, relative);
    if (!bytes || hash(bytes) !== digest) throw new Error(`Upstream reference differs from lock: ${relative}`);
    desired.set(relative, bytes);
  }
  for (const [name, skill] of Object.entries(lock.skills)) {
    if (!/^[a-z0-9-]+$/.test(name) || !skill.files?.["SKILL.md"]) throw new Error(`Invalid skill: ${name}`);
    const directory = `.agents/skills/${name}`;
    const expected = Object.keys(skill.files).map((file) => `${directory}/${file}`).sort();
    if (JSON.stringify(listFiles(source, directory).sort()) !== JSON.stringify(expected)) throw new Error(`Skill file set differs from lock: ${name}`);
    for (const [file, digest] of Object.entries(skill.files)) {
      const bytes = read(source, `${directory}/${file}`);
      if (!bytes || hash(bytes) !== digest) throw new Error(`Vendored skill differs from lock: ${name}/${file}`);
      const mode = skill.modes?.[file] ?? 0o644;
      if (![0o644, 0o755].includes(mode)) throw new Error(`Invalid skill mode: ${name}/${file}`);
      desired.set(`${directory}/${file}`, bytes);
      desired.set(`.claude/skills/${name}/${file}`, bytes);
      modes.set(`${directory}/${file}`, mode);
      modes.set(`.claude/skills/${name}/${file}`, mode);
    }
  }

  const changes = new Map();
  const next = { version: 1, profile, documents: {}, files: {}, modes: {}, skills: Object.keys(lock.skills).sort() };
  for (const document of DOCUMENTS) {
    const original = read(destination, document)?.toString() ?? "";
    const blocks = parseBlocks(original);
    const saved = previous.documents[document] ?? {};
    for (const [id, digest] of Object.entries(saved)) {
      if (!blocks.has(id) || hash(blocks.get(id).content) !== digest) throw new Error(`Locally modified managed block: ${document}:${id}`);
    }
    for (const id of blocks.keys()) {
      if (!Object.hasOwn(saved, id)) throw new Error(`Untracked managed block: ${document}:${id}`);
    }
    if (stateBytes && !previous.documents[document]) throw new Error(`Missing instruction state: ${document}`);
    let updated = original;
    next.documents[document] = {};
    // Work backwards to keep the offsets of earlier blocks intact.
    for (const [id, block] of [...blocks].sort((a, b) => b[1].start - a[1].start)) {
      const body = selected.includes(id) ? `\n${desired.get(`.agent-policy/${id}.md`).toString().trimEnd()}\n` : null;
      const replacement = body === null ? "" : `<!-- managed:${id}:start -->${body}<!-- managed:${id}:end -->`;
      updated = updated.slice(0, block.start) + replacement + updated.slice(block.end);
    }
    for (const id of selected) {
      const body = `\n${desired.get(`.agent-policy/${id}.md`).toString().trimEnd()}\n`;
      next.documents[document][id] = hash(body);
      if (!blocks.has(id)) {
        const addition = `<!-- managed:${id}:start -->${body}<!-- managed:${id}:end -->`;
        const currentBlocks = parseBlocks(updated);
        const preceding = selected.slice(0, selected.indexOf(id)).reverse().find((name) => currentBlocks.has(name));
        if (preceding) {
          const offset = currentBlocks.get(preceding).end;
          updated = updated.slice(0, offset) + `\n\n${addition}` + updated.slice(offset);
        } else updated = `${addition}\n\n${updated}`;
      }
    }
    // First migration prepends shared rules; every original byte stays app-owned.
    if (updated !== original) changes.set(document, Buffer.from(updated));
  }

  // Only directories explicitly owned by this bundle are checked. Convex and app skills remain app-owned.
  for (const name of new Set([...previous.skills, ...next.skills])) {
    if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`Invalid previous skill: ${name}`);
    for (const agent of [".agents", ".claude"]) {
      for (const relative of listFiles(destination, `${agent}/skills/${name}`)) {
        if (!desired.has(relative) && !Object.hasOwn(previous.files, relative)) throw new Error(`Unmanaged file in shared skill: ${relative}`);
      }
    }
  }
  const allowed = (relative) => relative === LOCK || /^\.agent-policy\/(common|base-stack|README)\.md$/.test(relative) || relative.startsWith(".agent-policy/upstream/") || [...previous.skills, ...next.skills].some((name) => [".agents", ".claude"].some((agent) => relative.startsWith(`${agent}/skills/${name}/`)));
  for (const relative of new Set([...Object.keys(previous.files), ...desired.keys()])) {
    if (!allowed(relative)) throw new Error(`Unexpected managed file in state: ${relative}`);
    const actual = read(destination, relative);
    const wanted = desired.get(relative);
    const digest = previous.files[relative];
    // An upstream source edited in place is allowed only when it matches the new desired content.
    const same = actual && wanted && actual.equals(wanted);
    const actualMode = actual ? fs.statSync(safePath(destination, relative)).mode & 0o777 : null;
    const wantedMode = modes.get(relative) ?? 0o644;
    const oldMode = previous.modes?.[relative];
    // The vendor importer has already removed retired canonical files in Base Stack.
    // Downstream deletions still conflict, and source deletions still in the lock fail above.
    const retiredSource = source === destination && relative.startsWith(".agents/skills/") && !wanted && !actual;
    if (digest && !retiredSource && (!actual || (hash(actual) !== digest && !same))) throw new Error(`Locally modified managed file: ${relative}`);
    if (actual && oldMode && actualMode !== oldMode && (!wanted || actualMode !== wantedMode)) throw new Error(`Locally modified file mode: ${relative}`);
    if (!digest && actual && !same) throw new Error(`Existing file conflicts with shared policy: ${relative}`);
    if (wanted) {
      next.files[relative] = hash(wanted);
      next.modes[relative] = wantedMode;
      if (!same || actualMode !== wantedMode) changes.set(relative, wanted);
    } else if (actual) changes.set(relative, null);
  }
  const nextBytes = Buffer.from(json(next));
  if (!stateBytes?.equals(nextBytes)) changes.set(STATE, nextBytes);
  return {
    changes: [...changes].map(([relative, bytes]) => (bytes === null ? { path: relative, bytes } : { path: relative, bytes, mode: modes.get(relative) ?? 0o644 })),
    paths: [...new Set([...DOCUMENTS, STATE, ...Object.keys(previous.files), ...desired.keys()])],
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({ options: {
      source: { type: "string", default: "." }, destination: { type: "string", default: "." },
      profile: { type: "string", default: "base-stack" }, migrate: { type: "boolean", default: false },
      check: { type: "boolean", default: false },
    } });
    const changes = syncAgentPolicy(values);
    console.log(changes.length ? `${values.check ? "Would update" : "Updated"} agent policy:\n${changes.join("\n")}` : "Agent policy is up to date.");
    if (values.check && changes.length) process.exitCode = 1;
  } catch (error) {
    console.error(`Agent policy sync failed: ${error.message}`);
    process.exitCode = 1;
  }
}

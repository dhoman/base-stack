#!/usr/bin/env node
// Template sync: plan every Sync Rule for one Downstream Repo, then write the whole
// Sync Plan. A hard error anywhere in planning means nothing is written.
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath } from "node:url";
import { applyChanges, listFiles, planAgentPolicy, safePath } from "./sync-agent-policy.mjs";

/** @typedef {import("./sync-agent-policy.mjs").Change} Change */
/** @typedef {{id: string, source: string, destination: string, strategy: string, legacyDestination?: string, include?: string[], excludedScripts?: string[], packages?: string[], keys?: string[], profiles?: string[], features?: string[], featureBlocks?: boolean}} SyncRule */
/** @typedef {{syncRules: SyncRule[], globalExcludes?: string[], features?: string[]}} Manifest */
/** @typedef {{repo: string, profile?: string, features?: string[], excludeRules?: string[], syncRuleOverrides?: Record<string, {strategy?: string}>, agentPolicy?: {initialize?: boolean}}} RepoConfig */
/** @typedef {Change & {ruleId: string}} PlannedChange */
/** @typedef {{ruleId: string, status: "synced" | "skipped", strategy?: string, reason?: string, notes: string[], warnings: string[]}} RuleOutcome */
/** @typedef {{changes: Change[], claims: string[], notes: string[], warnings: string[]}} StrategyResult */
/** @typedef {{source: string, destination: string, rule: SyncRule, repo: RepoConfig, profile: string, globalExcludes: string[], knownFeatures: string[]}} StrategyInput */

const SYNC_PROFILES = ["base-stack", "agents-only"];

/** Strip trailing slashes so manifest paths like "components/ui/" become path roots.
 * @param {string} relative @returns {string} */
function trim(relative) {
  return relative.replace(/\/+$/, "");
}

/** @param {string} root @param {string} relative @returns {{kind: "file" | "dir", mode: number} | null} */
function stat(root, relative) {
  const target = safePath(root, relative);
  if (!fs.existsSync(target)) return null;
  const stats = fs.lstatSync(target);
  return { kind: stats.isDirectory() ? "dir" : "file", mode: stats.mode & 0o777 };
}

/** @param {string} root @param {string} relative @returns {Buffer} */
function read(root, relative) {
  return fs.readFileSync(safePath(root, relative));
}

/** @returns {StrategyResult} */
function result() {
  return { changes: [], claims: [], notes: [], warnings: [] };
}

const FEATURE_MARKER = /^\s*\/\/ feature:([a-z0-9-]+):(start|end)\s*$/;

/** Keep `// feature:<name>:start` ... `// feature:<name>:end` blocks only for repos with that Feature.
 * Kept blocks keep their marker lines, so a repo that has the Feature syncs the source unchanged.
 * Blocks cannot nest, and every marker must name a Feature the manifest knows.
 * @param {string} text @param {string[]} features @param {string[]} known @param {string} file @returns {string} */
export function applyFeatureBlocks(text, features, known, file) {
  const kept = [];
  /** @type {string | null} */
  let open = null;
  for (const line of text.split("\n")) {
    const marker = FEATURE_MARKER.exec(line);
    if (marker) {
      const [, feature, edge] = marker;
      if (!known.includes(feature)) throw new Error(`${file} marks an unknown feature block: ${feature}`);
      if (edge === "start") {
        if (open !== null) throw new Error(`${file} opens feature block ${feature} inside ${open}`);
        open = feature;
      } else {
        if (open !== feature) throw new Error(`${file} closes feature block ${feature} that is not open`);
        open = null;
      }
      if (features.includes(feature)) kept.push(line);
      continue;
    }
    if (open === null || features.includes(open)) kept.push(line);
  }
  if (open !== null) throw new Error(`${file} never closes feature block ${open}`);
  return kept.join("\n");
}

/** Plan one source file onto one destination path.
 * @param {StrategyInput} input @param {StrategyResult} out @param {string} from @param {string} to
 * @param {"overwrite" | "add-only" | "skip-if-modified"} policy @returns {void} */
function planCopy({ source, destination, rule, repo, knownFeatures }, out, from, to, policy) {
  let bytes = read(source, from);
  if (rule.featureBlocks) {
    bytes = Buffer.from(applyFeatureBlocks(bytes.toString("utf8"), repo.features ?? [], knownFeatures, from));
  }
  const existing = stat(destination, to);
  out.claims.push(to);
  if (!existing) {
    out.changes.push({ path: to, bytes, mode: stat(source, from).mode });
    return;
  }
  if (existing.kind === "dir") throw new Error(`Destination is a directory: ${to}`);
  if (read(destination, to).equals(bytes)) return;
  if (policy === "overwrite") out.changes.push({ path: to, bytes });
  else if (policy === "skip-if-modified") out.notes.push(`Skipped (modified in downstream): ${to}`);
}

/** Plan a file or directory rule, honouring `include` and global excludes.
 * @param {StrategyInput} input @param {"overwrite" | "add-only"} policy @returns {StrategyResult} */
function planTree(input, policy) {
  const out = result();
  const from = trim(input.rule.source);
  const to = trim(input.rule.destination);
  const kind = stat(input.source, from)?.kind;
  if (kind === "file") {
    planCopy(input, out, from, to, policy);
  } else if (kind === "dir" && input.rule.include?.length) {
    for (const relative of input.rule.include) {
      if (stat(input.source, `${from}/${relative}`)?.kind === "file") planCopy(input, out, `${from}/${relative}`, `${to}/${relative}`, policy);
      else out.warnings.push(`Include file not found: ${from}/${relative}`);
    }
  } else if (kind === "dir") {
    for (const file of listFiles(input.source, from)) {
      const excluded = input.globalExcludes.some((entry) => (entry.endsWith("/") ? file.startsWith(entry) : file === entry));
      if (!excluded) planCopy(input, out, file, `${to}/${file.slice(from.length + 1)}`, policy);
    }
  } else {
    out.warnings.push(`Source not found: ${from}`);
  }
  return out;
}

/** @param {StrategyInput} input @param {"overwrite" | "skip-if-modified"} policy @returns {StrategyResult} */
function planFile(input, policy) {
  const out = result();
  const from = trim(input.rule.source);
  if (stat(input.source, from)?.kind !== "file") out.warnings.push(`Source file not found: ${from}`);
  else planCopy(input, out, from, trim(input.rule.destination), policy);
  return out;
}

/** Move a customized legacy file to the new name instead of replacing it.
 * @param {StrategyInput} input @returns {StrategyResult} */
function planRename(input) {
  const out = result();
  const { rule, source, destination } = input;
  const from = trim(rule.source);
  const to = trim(rule.destination);
  if (!rule.legacyDestination) throw new Error(`[${rule.id}] rename-if-present requires legacyDestination`);
  const legacy = trim(rule.legacyDestination);
  if (stat(source, from)?.kind !== "file") {
    out.warnings.push(`Source file not found: ${from}`);
    return out;
  }
  out.claims.push(to, legacy);
  const current = stat(destination, to);
  const previous = stat(destination, legacy);
  if (current && previous) throw new Error(`Both destination and legacy destination exist: ${to} and ${legacy}`);
  if (current) return out;
  if (previous) {
    out.changes.push({ path: to, bytes: read(destination, legacy), mode: previous.mode }, { path: legacy, bytes: null });
    out.notes.push(`Renamed (preserved): ${legacy} -> ${to}`);
  } else {
    out.changes.push({ path: to, bytes: read(source, from), mode: stat(source, from).mode });
  }
  return out;
}

/** Append variables the downstream .env file lacks; never change existing ones.
 * @param {StrategyInput} input @returns {StrategyResult} */
function planEnv(input) {
  const out = result();
  const from = trim(input.rule.source);
  const to = trim(input.rule.destination);
  if (stat(input.source, from)?.kind !== "file") {
    out.warnings.push(`Source file not found: ${from}`);
    return out;
  }
  if (!stat(input.destination, to)) {
    planCopy(input, out, from, to, "overwrite");
    return out;
  }
  out.claims.push(to);
  const original = read(input.destination, to).toString();
  let updated = original;
  for (const line of read(input.source, from).toString().split("\n")) {
    if (/^\s*#/.test(line) || line.replaceAll(" ", "") === "") continue;
    const name = line.split("=")[0];
    if (!updated.split("\n").some((existing) => existing.startsWith(`${name}=`))) updated += `\n${line}\n`;
  }
  if (updated !== original) out.changes.push({ path: to, bytes: Buffer.from(updated) });
  return out;
}

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const VERSION_FLOOR = /^[\^~]?(\d+)\.(\d+)\.(\d+)(?:-([^+]+))?(?:\+.*)?$/;

/** The lowest version a plain `1.2.3`, `^1.2.3` or `~1.2.3` range allows, or null for any other range.
 * @param {unknown} range @returns {{core: number[], pre: string | null} | null} */
function versionFloor(range) {
  const match = typeof range === "string" ? VERSION_FLOOR.exec(range.trim()) : null;
  return match ? { core: match.slice(1, 4).map(Number), pre: match[4] ?? null } : null;
}

/** Negative when `a` is lower. A prerelease sorts below the release it precedes; two different
 * prereleases of one version return null, since their order is not worth guessing.
 * @param {{core: number[], pre: string | null}} a @param {{core: number[], pre: string | null}} b @returns {number | null} */
function compareVersions(a, b) {
  for (let i = 0; i < 3; i += 1) if (a.core[i] !== b.core[i]) return a.core[i] - b.core[i];
  if (a.pre === b.pre) return 0;
  if (a.pre === null) return 1;
  if (b.pre === null) return -1;
  return null;
}

/** Raise each listed package to the template's range in whichever dependency block the app keeps it.
 * Never adds a package the app lacks and never lowers an app that is already ahead.
 * @param {Record<string, unknown>} template @param {Record<string, unknown>} merged
 * @param {string[]} packages @param {StrategyResult} out @returns {void} */
function raisePackageVersions(template, merged, packages, out) {
  const blocks = ["dependencies", "devDependencies"];
  for (const name of packages) {
    const want = blocks.map((block) => template[block]).find((deps) => isObject(deps) && name in deps)?.[name];
    const block = blocks.find((key) => isObject(merged[key]) && name in merged[key]);
    if (want === undefined || block === undefined) continue;
    const have = merged[block][name];
    const [wantFloor, haveFloor] = [versionFloor(want), versionFloor(have)];
    const order = wantFloor && haveFloor ? compareVersions(haveFloor, wantFloor) : null;
    if (order === null) {
      out.warnings.push(`Cannot compare ${name} versions (${have} vs template ${want}), leaving ${block} unchanged`);
      continue;
    }
    if (order >= 0) continue;
    merged[block] = { ...merged[block], [name]: want };
    out.notes.push(`Raised ${name} from ${have} to ${want}`);
  }
}

/** Merge the template's `scripts` into an existing package.json; template keys win unless excluded.
 * Packages listed in `rule.packages` are raised to the template's version; other fields stay app-owned.
 * @param {StrategyInput} input @returns {StrategyResult} */
function planScripts(input) {
  const out = result();
  const from = trim(input.rule.source);
  const to = trim(input.rule.destination);
  if (stat(input.source, from)?.kind !== "file") {
    out.warnings.push(`Source file not found: ${from}`);
    return out;
  }
  // Never create a package.json: it would bring template deps and name into the app.
  if (stat(input.destination, to)?.kind !== "file") {
    out.warnings.push(`Destination package.json not found, skipping: ${to}`);
    return out;
  }
  out.claims.push(to);
  let template;
  let current;
  try {
    template = JSON.parse(read(input.source, from).toString());
    current = JSON.parse(read(input.destination, to).toString());
  } catch {
    out.warnings.push(`Could not parse package.json, skipping: ${to}`);
    return out;
  }
  if (!isObject(template) || !isObject(current)) {
    out.warnings.push(`Could not parse package.json, skipping: ${to}`);
    return out;
  }
  const shared = { ...(isObject(template.scripts) ? template.scripts : {}) };
  for (const name of input.rule.excludedScripts ?? []) delete shared[name];
  const merged = { ...current, scripts: { ...(isObject(current.scripts) ? current.scripts : {}), ...shared } };
  raisePackageVersions(template, merged, input.rule.packages ?? [], out);
  if (!isDeepStrictEqual(merged, current)) out.changes.push({ path: to, bytes: Buffer.from(`${JSON.stringify(merged, null, 2)}\n`) });
  return out;
}

/** @param {StrategyInput} input @returns {StrategyResult} */
function planAgentPolicyRule(input) {
  const { changes, paths } = planAgentPolicy({
    source: input.source,
    destination: input.destination,
    profile: input.profile,
    migrate: input.repo.agentPolicy?.initialize === true,
  });
  return { changes, claims: paths, notes: [], warnings: [] };
}

/** Set the template's values for `rule.keys` in a JSON file; every other key stays as the app has it.
 * Creates the file from the template when the app has none.
 * @param {StrategyInput} input @returns {StrategyResult} */
function planJsonKeys(input) {
  const out = result();
  const from = trim(input.rule.source);
  const to = trim(input.rule.destination);
  const keys = input.rule.keys ?? [];
  if (keys.length === 0) throw new Error(`[${input.rule.id}] merge-json-keys requires keys`);
  if (stat(input.source, from)?.kind !== "file") {
    out.warnings.push(`Source file not found: ${from}`);
    return out;
  }
  if (stat(input.destination, to)?.kind !== "file") {
    planCopy(input, out, from, to, "overwrite");
    return out;
  }
  out.claims.push(to);
  let template;
  let current;
  try {
    template = JSON.parse(read(input.source, from).toString());
    current = JSON.parse(read(input.destination, to).toString());
  } catch {
    out.warnings.push(`Could not parse JSON, skipping: ${to}`);
    return out;
  }
  if (!isObject(template) || !isObject(current)) {
    out.warnings.push(`Could not parse JSON, skipping: ${to}`);
    return out;
  }
  const merged = { ...current };
  for (const key of keys) {
    if (key in template) merged[key] = template[key];
    else delete merged[key];
  }
  if (!isDeepStrictEqual(merged, current)) out.changes.push({ path: to, bytes: Buffer.from(`${JSON.stringify(merged, null, 2)}\n`) });
  return out;
}

/** @type {Record<string, (input: StrategyInput) => StrategyResult>} */
const STRATEGIES = {
  "managed-agent-policy": planAgentPolicyRule,
  replace: (input) => planFile(input, "overwrite"),
  "skip-if-modified": (input) => planFile(input, "skip-if-modified"),
  merge: (input) => planTree(input, "overwrite"),
  "merge-add-only": (input) => planTree(input, "add-only"),
  "rename-if-present": planRename,
  "merge-env": planEnv,
  "merge-scripts-package-json": planScripts,
  "merge-json-keys": planJsonKeys,
};

/** A misspelled feature would silently drop a rule from (or never add it to) a repo, so names must be known.
 * @param {unknown} features @param {string[]} known @param {string} owner @returns {void} */
function validateFeatures(features, known, owner) {
  if (features === undefined) return;
  if (!Array.isArray(features)) throw new Error(`features for ${owner} must be an array`);
  for (const feature of features) {
    if (!known.includes(feature)) throw new Error(`features for ${owner} names an unknown feature: ${feature}`);
  }
}

/** Reject manifest and repo config mistakes before planning, so a typo never silently syncs a protected rule.
 * @param {Manifest} manifest @param {RepoConfig} repo @returns {void} */
export function validateConfig(manifest, repo) {
  const known = manifest.features ?? [];
  if (!Array.isArray(known) || !known.every((feature) => typeof feature === "string")) {
    throw new Error("Manifest features must be an array of strings");
  }
  const ids = new Set();
  for (const rule of manifest.syncRules) {
    if (ids.has(rule.id)) throw new Error(`Duplicate sync rule id: ${rule.id}`);
    ids.add(rule.id);
    if (!Object.hasOwn(STRATEGIES, rule.strategy)) throw new Error(`Unknown strategy for [${rule.id}]: ${rule.strategy}`);
    validateFeatures(rule.features, known, `[${rule.id}]`);
  }
  const profile = repo.profile ?? "base-stack";
  if (!SYNC_PROFILES.includes(profile)) throw new Error(`Unknown sync profile for ${repo.repo}: ${profile}`);
  validateFeatures(repo.features, known, repo.repo);
  for (const id of repo.excludeRules ?? []) {
    if (!ids.has(id)) throw new Error(`excludeRules for ${repo.repo} names an unknown rule: ${id}`);
  }
  for (const [id, override] of Object.entries(repo.syncRuleOverrides ?? {})) {
    if (!ids.has(id)) throw new Error(`syncRuleOverrides for ${repo.repo} names an unknown rule: ${id}`);
    // An override without a valid strategy (e.g. a misspelled key) would silently fall back to the manifest strategy.
    const unknown = Object.keys(override).filter((key) => key !== "strategy");
    if (unknown.length) throw new Error(`syncRuleOverrides for ${repo.repo} has unknown fields on [${id}]: ${unknown.join(", ")}`);
    const strategy = override.strategy;
    if (strategy === undefined) throw new Error(`syncRuleOverrides for ${repo.repo} has no strategy on [${id}]`);
    if (strategy !== "skip" && !Object.hasOwn(STRATEGIES, strategy)) {
      throw new Error(`syncRuleOverrides for ${repo.repo} sets an unknown strategy on [${id}]: ${strategy}`);
    }
  }
}

/** Plan every Sync Rule for one Downstream Repo without writing anything.
 * @param {{source: string, destination: string, manifest: Manifest, repo: RepoConfig}} options
 * @returns {{changes: PlannedChange[], rules: RuleOutcome[]}} */
export function planSync({ source, destination, manifest, repo }) {
  source = path.resolve(source);
  destination = path.resolve(destination);
  validateConfig(manifest, repo);
  const profile = repo.profile ?? "base-stack";
  const features = repo.features ?? [];
  const globalExcludes = manifest.globalExcludes ?? [];
  /** @type {Map<string, string>} */
  const owners = new Map();
  /** @type {PlannedChange[]} */
  const changes = [];
  /** @type {RuleOutcome[]} */
  const rules = [];

  for (const rule of manifest.syncRules) {
    const skip = (reason) => rules.push({ ruleId: rule.id, status: "skipped", reason, notes: [], warnings: [] });
    if (!(rule.profiles ?? ["base-stack"]).includes(profile)) {
      skip(`outside ${profile} profile`);
      continue;
    }
    if (rule.features?.length && !rule.features.some((feature) => features.includes(feature))) {
      skip(`requires feature: ${rule.features.join(" or ")}`);
      continue;
    }
    if (repo.excludeRules?.includes(rule.id)) {
      skip(`excluded for ${repo.repo}`);
      continue;
    }
    const strategy = repo.syncRuleOverrides?.[rule.id]?.strategy ?? rule.strategy;
    if (strategy === "skip") {
      skip("overridden to skip");
      continue;
    }

    const planned = STRATEGIES[strategy]({ source, destination, rule, repo, profile, globalExcludes, knownFeatures: manifest.features ?? [] });
    for (const claim of planned.claims) {
      const owner = owners.get(claim);
      if (owner && owner !== rule.id) throw new Error(`Sync rules [${owner}] and [${rule.id}] both target ${claim}`);
      owners.set(claim, rule.id);
    }
    changes.push(...planned.changes.map((change) => ({ ...change, ruleId: rule.id })));
    rules.push({ ruleId: rule.id, status: "synced", strategy, notes: planned.notes, warnings: planned.warnings });
  }
  return { changes, rules };
}

/** @param {{changes: PlannedChange[], rules: RuleOutcome[]}} plan @returns {string} */
export function formatPlan({ changes, rules }) {
  const lines = [];
  for (const outcome of rules) {
    if (outcome.status === "skipped") {
      lines.push(`SKIP: [${outcome.ruleId}] ${outcome.reason}`);
      continue;
    }
    lines.push(`SYNC: [${outcome.ruleId}] (strategy: ${outcome.strategy})`);
    for (const change of changes.filter((entry) => entry.ruleId === outcome.ruleId)) {
      lines.push(`  ${change.bytes === null ? "Delete" : "Write"}: ${change.path}`);
    }
    for (const note of outcome.notes) lines.push(`  ${note}`);
    for (const warning of outcome.warnings) lines.push(`  WARNING: ${warning}`);
  }
  return lines.join("\n");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [source, destination, manifestFile, reposFile, target] = process.argv.slice(2);
    if (!target) throw new Error("Usage: sync-to-repo.mjs <source> <destination> <manifest> <repos-config> <repo>");
    const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
    const repo = JSON.parse(fs.readFileSync(reposFile, "utf8")).repositories.find((entry) => entry.repo === target);
    if (!repo) throw new Error(`Repository ${target} not found in config`);
    const plan = planSync({ source, destination, manifest, repo });
    console.log(formatPlan(plan));
    applyChanges(destination, plan.changes);
    console.log(`\n${plan.changes.length} change(s) written to ${destination}`);
  } catch (error) {
    console.error(`Template sync failed: ${error.message}`);
    process.exitCode = 1;
  }
}

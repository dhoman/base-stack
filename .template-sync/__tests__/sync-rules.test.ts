// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  applyChanges,
  planSync as plan,
  syncAgentPolicy,
  validateConfig,
  type SyncRule,
} from "sync-stack";
import config from "../../sync-stack.config.mjs";

const ROOT = path.resolve(__dirname, "../..");
const planSync = (
  options: Parameters<typeof plan>[0]
): ReturnType<typeof plan> => plan({ config, ...options });
const MANIFEST = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../sync-manifest.json"), "utf8")
) as { syncRules: SyncRule[]; globalExcludes: string[]; features: string[] };
const DOWNSTREAM_REPOS = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../downstream-repos.json"), "utf8")
) as { repositories: Array<Record<string, unknown> & { repo: string }> };

interface RunSyncOptions {
  rules: SyncRule[];
  sourceFiles?: Record<string, string>;
  destFiles?: Record<string, string>;
  globalExcludes?: string[];
  features?: string[];
  repoConfig?: Partial<RepoConfig>;
}

type RepoConfig = Record<string, unknown> & { repo: string };
type Plan = ReturnType<typeof planSync>;
type RuleOutcome = Plan["rules"][number];

interface RunSyncResult {
  plan: Plan;
  outcome: (ruleId: string) => RuleOutcome;
  destDir: string;
  read: (relPath: string) => string;
  exists: (relPath: string) => boolean;
}

let sandbox: string;

beforeEach(() => {
  sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "template-sync-test-"));
});

afterEach(() => {
  fs.rmSync(sandbox, { recursive: true, force: true });
});

function writeFiles(baseDir: string, files: Record<string, string>): void {
  for (const [relPath, content] of Object.entries(files)) {
    const fullPath = path.join(baseDir, relPath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, content);
  }
}

function setup(options: RunSyncOptions): {
  sourceDir: string;
  destDir: string;
  manifest: { syncRules: SyncRule[]; globalExcludes: string[]; features?: string[] };
  repo: RepoConfig;
} {
  const runDir = fs.mkdtempSync(path.join(sandbox, "run-"));
  const sourceDir = path.join(runDir, "source");
  const destDir = path.join(runDir, "dest");
  fs.mkdirSync(sourceDir, { recursive: true });
  fs.mkdirSync(destDir, { recursive: true });
  writeFiles(sourceDir, options.sourceFiles ?? {});
  writeFiles(destDir, options.destFiles ?? {});
  return {
    sourceDir,
    destDir,
    manifest: {
      syncRules: options.rules,
      globalExcludes: options.globalExcludes ?? [],
      features: options.features,
    },
    repo: { repo: "test-app", ...(options.repoConfig ?? {}) },
  };
}

function runSync(options: RunSyncOptions): RunSyncResult {
  const { sourceDir, destDir, manifest, repo } = setup(options);
  const plan = planSync({ source: sourceDir, destination: destDir, manifest, repo });
  applyChanges(destDir, plan.changes);

  return {
    plan,
    outcome: (ruleId: string): RuleOutcome =>
      plan.rules.find((rule) => rule.ruleId === ruleId)!,
    destDir,
    read: (relPath: string): string =>
      fs.readFileSync(path.join(destDir, relPath), "utf8"),
    exists: (relPath: string): boolean =>
      fs.existsSync(path.join(destDir, relPath)),
  };
}

describe("Eunomia sync policy", () => {
  const eunomiaConfig = DOWNSTREAM_REPOS.repositories.find(
    (repository) => repository.repo === "eunomia"
  );
  // Eunomia's config names both rules, so both must be in the manifest.
  const eunomiaRules = MANIFEST.syncRules.filter((rule) =>
    ["tailwind-config", "ui-components"].includes(rule.id)
  );

  it("skips the downstream-owned Tailwind configuration", () => {
    expect(eunomiaConfig).toBeDefined();
    const result = runSync({
      rules: eunomiaRules,
      sourceFiles: { "tailwind.config.ts": "template palette" },
      destFiles: { "tailwind.config.ts": "Eunomia palette" },
      features: MANIFEST.features,
      repoConfig: eunomiaConfig,
    });

    expect(result.read("tailwind.config.ts")).toBe("Eunomia palette");
    expect(result.outcome("tailwind-config")).toMatchObject({
      status: "skipped",
      reason: "excluded for eunomia",
    });
  });

  it("preserves existing UI components while adding new shared components", () => {
    expect(eunomiaConfig).toBeDefined();
    const result = runSync({
      rules: eunomiaRules,
      sourceFiles: {
        "components/ui/button.tsx": "template button",
        "components/ui/new-component.tsx": "new shared component",
      },
      destFiles: { "components/ui/button.tsx": "Eunomia button" },
      features: MANIFEST.features,
      repoConfig: eunomiaConfig,
    });

    expect(result.read("components/ui/button.tsx")).toBe("Eunomia button");
    expect(result.read("components/ui/new-component.tsx")).toBe(
      "new shared component"
    );
  });
});

describe("WebMCP sync rules", () => {
  const WEBMCP_PATHS = [
    "components/agent-tools-provider.tsx",
    "components/ui/alert-dialog.tsx",
    "lib/agent-tools/registry.ts",
    "lib/agent-tools/webmcp-transport.ts",
  ];
  // App-owned: they import the app's own Convex functions.
  const APP_OWNED_PATHS = [
    "components/app-agent-tools.tsx",
    "lib/agent-tools/todo-tools.ts",
    "lib/agent-tools/__tests__/todo-tools.test.ts",
  ];

  function plannedPaths(repoName: string): string[] {
    const repo = DOWNSTREAM_REPOS.repositories.find((r) => r.repo === repoName);
    expect(repo).toBeDefined();
    const destination = fs.mkdtempSync(path.join(os.tmpdir(), "webmcp-sync-"));
    try {
      const plan = planSync({
        source: path.resolve(__dirname, "../.."),
        destination,
        manifest: MANIFEST,
        repo: repo!,
      });
      return plan.changes.map((change) => change.path);
    } finally {
      fs.rmSync(destination, { recursive: true, force: true });
    }
  }

  it("sends the agent tool files to a repo with the webmcp feature", () => {
    const paths = plannedPaths("eunomia");
    expect(paths).toEqual(expect.arrayContaining(WEBMCP_PATHS));
    for (const appOwned of APP_OWNED_PATHS) expect(paths).not.toContain(appOwned);
  });

  it("sends none of them, including the AlertDialog, to a repo without it", () => {
    const paths = plannedPaths("stonks");
    for (const webmcp of WEBMCP_PATHS) expect(paths).not.toContain(webmcp);
    expect(paths.some((p) => p.startsWith("lib/agent-tools/"))).toBe(false);
    expect(paths).toContain("components/ui/button.tsx");
  });
});

describe("Greptile config sync", () => {
  const rule = MANIFEST.syncRules.find((entry) => entry.id === "greptile-config")!;
  const sharedConfig = fs.readFileSync(
    path.resolve(__dirname, "../../.greptile/config.json"), "utf8"
  );

  it.each(["base-stack", "agents-only"])(
    "updates shared settings and preserves app-owned files for %s",
    (profile) => {
      const result = runSync({
        rules: [rule],
        repoConfig: { profile },
        sourceFiles: {
          ".greptile/config.json": sharedConfig,
          ".greptile/rules.md": "Base Stack rules must stay here",
          ".greptile/template-only.md": "not included in sync",
        },
        destFiles: {
          ".greptile/config.json": '{"autoReview": ["open", "push"]}',
          ".greptile/rules.md": "App review rules",
          ".greptile/files.json": '{"context": "app-specific"}',
        },
      });

      expect(result.read(".greptile/config.json")).toBe(sharedConfig);
      expect(result.read(".greptile/rules.md")).toBe("App review rules");
      expect(result.read(".greptile/files.json")).toBe('{"context": "app-specific"}');
      expect(result.exists(".greptile/template-only.md")).toBe(false);
    }
  );

  it("adds settings to a repo without a Greptile folder", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { ".greptile/config.json": sharedConfig },
    });

    expect(result.read(".greptile/config.json")).toBe(sharedConfig);
  });
});

describe("downstream agent skill ownership", () => {
  const rulesById = new Map(
    MANIFEST.syncRules.map((rule) => [rule.id, rule] as const)
  );

  it("adds missing template skills without overwriting downstream skills", () => {
    const result = runSync({
      rules: [rulesById.get("claude-skills")!],
      sourceFiles: {
        ".claude/skills/convex/SKILL.md": "template convex skill",
        ".claude/skills/convex-setup-auth/SKILL.md": "new shared skill",
        ".claude/skills/unslop/SKILL.md": "owned exclusively by agent-policy",
      },
      destFiles: {
        ".claude/skills/convex/SKILL.md": "downstream convex skill",
        ".claude/skills/app-only/SKILL.md": "app-only skill",
      },
    });

    expect(result.read(".claude/skills/convex/SKILL.md")).toBe(
      "downstream convex skill"
    );
    expect(result.read(".claude/skills/convex-setup-auth/SKILL.md")).toBe(
      "new shared skill"
    );
    expect(result.read(".claude/skills/app-only/SKILL.md")).toBe(
      "app-only skill"
    );
    expect(result.exists(".claude/skills/unslop/SKILL.md")).toBe(false);
  });

  it("preserves an existing downstream skills lockfile", () => {
    const downstreamLockfile = JSON.stringify({
      version: 1,
      skills: {
        "convex-app-only": { computedHash: "downstream-hash" },
      },
    });
    const result = runSync({
      rules: [rulesById.get("skills-lockfile")!],
      sourceFiles: {
        "skills-lock.json": JSON.stringify({
          version: 1,
          skills: { convex: { computedHash: "template-hash" } },
        }),
      },
      destFiles: { "skills-lock.json": downstreamLockfile },
    });

    expect(result.read("skills-lock.json")).toBe(downstreamLockfile);
  });
});

describe("Base Stack sync configuration", () => {
  it("gives apps without billing-stripe Base Stack's http.ts minus the Stripe wiring", () => {
    const root = path.resolve(__dirname, "../..");
    const rule = MANIFEST.syncRules.find((entry) => entry.id === "convex-http")!;
    const run = (features: string[]): string => {
      const destDir = fs.mkdtempSync(path.join(sandbox, "http-"));
      const plan = planSync({
        source: root,
        destination: destDir,
        manifest: { ...MANIFEST, syncRules: [rule] },
        repo: { repo: "test-app", features },
      });
      applyChanges(destDir, plan.changes);
      return fs.readFileSync(path.join(destDir, "convex/http.ts"), "utf8");
    };
    const withoutBilling = run([]);
    expect(withoutBilling).not.toMatch(/stripe|billing|feature:/i);
    expect(withoutBilling).toContain("handleClerkWebhook");
    expect(run(["billing-stripe"])).toBe(
      fs.readFileSync(path.join(root, "convex/http.ts"), "utf8")
    );
  });

  it("is how the manifest syncs convex.json, and Base Stack keeps AI files off", () => {
    expect(MANIFEST.syncRules.find((r) => r.destination === "convex.json")).toMatchObject({
      strategy: "merge-json-keys",
      keys: ["aiFiles"],
    });
    const own = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, "../../convex.json"), "utf8")
    );
    expect(own.aiFiles).toEqual({ enabled: false });
  });

  it("lists only packages the template depends on", () => {
    const template = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../package.json"), "utf8"));
    const packages = MANIFEST.syncRules.find((entry) => entry.id === "package-scripts")?.packages ?? [];
    expect(packages.length).toBeGreaterThan(0);
    for (const name of packages) {
      expect(template.dependencies?.[name] ?? template.devDependencies?.[name], name).toBeDefined();
    }
  });

  it("accepts every configured downstream repo against the real manifest", () => {
    for (const repo of DOWNSTREAM_REPOS.repositories) {
      expect(() => validateConfig(MANIFEST, repo, config)).not.toThrow();
    }
  });

  it("documents only strategies the engine accepts", () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, "../sync-manifest.json"), "utf8")
    ) as { strategies: Record<string, string> };
    const syncRules = Object.keys(manifest.strategies).map((strategy) => ({
      id: strategy,
      source: "x",
      destination: "x",
      strategy,
    }));
    expect(() => validateConfig({ syncRules }, { repo: "test-app" }, config)).not.toThrow();
  });

  it("plans no changes when Base Stack syncs onto itself", () => {
    const root = path.resolve(__dirname, "../..");
    const repo = DOWNSTREAM_REPOS.repositories.find(
      (entry) => entry.repo === "stonks"
    )!;
    const plan = planSync({ source: root, destination: root, manifest: MANIFEST, repo });
    expect(plan.changes).toEqual([]);
  });

  it("keeps application files out of agents-only repos", () => {
    const destination = fs.mkdtempSync(path.join(sandbox, "agents-only-"));
    const { changes } = planSync({
      source: ROOT,
      destination,
      manifest: MANIFEST,
      repo: { repo: "test-app", profile: "agents-only", agentPolicy: { initialize: true } },
    });
    const shared = /^(AGENTS\.md|CLAUDE\.md|\.agent-policy\/|\.agents\/skills\/|\.claude\/skills\/|\.greptile\/config\.json$)/;
    expect(changes.length).toBeGreaterThan(0);
    expect(changes.filter((change) => !shared.test(change.path))).toEqual([]);
    const agents = changes.find((change) => change.path === "AGENTS.md")!;
    expect(agents.bytes!.toString()).not.toContain("managed:base-stack");
  });

  it("has up-to-date managed agent files", () => {
    expect(
      syncAgentPolicy({
        source: ROOT,
        destination: ROOT,
        profiles: config.profiles,
        profile: config.defaultProfile,
        check: true,
      })
    ).toEqual([]);
  });

  it("never sends the template's own agent scripts to apps", () => {
    const rule = MANIFEST.syncRules.find((entry) => entry.id === "package-scripts")!;
    expect(rule.excludedScripts).toEqual(
      expect.arrayContaining(["agents:sync", "agents:check", "agents:vendor"])
    );
  });

  it("uses one sync-stack version in package.json and every workflow", () => {
    const { devDependencies } = JSON.parse(
      fs.readFileSync(path.join(ROOT, "package.json"), "utf8")
    ) as { devDependencies: Record<string, string> };
    const version = /\/download\/v([^/]+)\//.exec(devDependencies["sync-stack"])?.[1];
    expect(version).toBeDefined();
    for (const file of ["template-sync", "cleanup-sync-branches", "upstream-relay"]) {
      const workflow = fs.readFileSync(
        path.join(ROOT, `.github/workflows/${file}.yml`),
        "utf8"
      );
      expect(workflow, file).toMatch(
        new RegExp(`uses: dhoman/sync-stack/\\.github/workflows/[a-z]+\\.yml@v${version}\\n`)
      );
    }
  });
});

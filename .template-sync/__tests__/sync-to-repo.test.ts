// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { applyChanges } from "../scripts/sync-agent-policy.mjs";
import { planSync, validateConfig } from "../scripts/sync-to-repo.mjs";

const CLI = path.resolve(__dirname, "../scripts/sync-to-repo.mjs");
const MANIFEST = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../sync-manifest.json"), "utf8")
) as { syncRules: SyncRule[]; globalExcludes: string[]; features: string[] };
const DOWNSTREAM_REPOS = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../downstream-repos.json"), "utf8")
) as { repositories: Array<Record<string, unknown> & { repo: string }> };

interface SyncRule {
  id: string;
  source: string;
  destination: string;
  legacyDestination?: string;
  strategy: string;
  include?: string[];
  excludedScripts?: string[];
  packages?: string[];
  keys?: string[];
  features?: string[];
}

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

describe("replace strategy", () => {
  const rule: SyncRule = {
    id: "config",
    source: "config.ts",
    destination: "config.ts",
    strategy: "replace",
  };

  it("overwrites an existing destination file", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { "config.ts": "template version" },
      destFiles: { "config.ts": "downstream version" },
    });
    expect(result.read("config.ts")).toBe("template version");
  });

  it("creates the destination file and parent directories when missing", () => {
    const result = runSync({
      rules: [
        {
          id: "nested",
          source: "a/b/file.ts",
          destination: "a/b/file.ts",
          strategy: "replace",
        },
      ],
      sourceFiles: { "a/b/file.ts": "content" },
    });
    expect(result.read("a/b/file.ts")).toBe("content");
  });

  it("warns without failing when the source file is missing", () => {
    const result = runSync({ rules: [rule] });
    expect(result.outcome("config").warnings).toEqual(["Source file not found: config.ts"]);
    expect(result.exists("config.ts")).toBe(false);
  });
});

describe("merge strategy", () => {
  const rule: SyncRule = {
    id: "components",
    source: "components/",
    destination: "components/",
    strategy: "merge",
  };

  it("adds new files, updates changed files, and preserves downstream-only files", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: {
        "components/new.tsx": "new component",
        "components/shared.tsx": "template version",
      },
      destFiles: {
        "components/shared.tsx": "old version",
        "components/app-only.tsx": "downstream only",
      },
    });
    expect(result.read("components/new.tsx")).toBe("new component");
    expect(result.read("components/shared.tsx")).toBe("template version");
    expect(result.read("components/app-only.tsx")).toBe("downstream only");
  });

  it("only touches files listed in include when provided", () => {
    const result = runSync({
      rules: [{ ...rule, include: ["dev.sh"] }],
      sourceFiles: {
        "components/dev.sh": "template dev",
        "components/other.sh": "template other",
      },
      destFiles: { "components/other.sh": "downstream other" },
    });
    expect(result.read("components/dev.sh")).toBe("template dev");
    expect(result.read("components/other.sh")).toBe("downstream other");
  });

  it("skips files listed in globalExcludes", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: {
        "components/synced.tsx": "synced",
        "components/excluded.tsx": "should not sync",
      },
      globalExcludes: ["components/excluded.tsx"],
    });
    expect(result.read("components/synced.tsx")).toBe("synced");
    expect(result.exists("components/excluded.tsx")).toBe(false);
  });
});

describe("merge-add-only strategy", () => {
  const rule: SyncRule = {
    id: "docs",
    source: "docs/",
    destination: "docs/",
    strategy: "merge-add-only",
  };

  it("adds new files but never overwrites existing ones", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: {
        "docs/new.md": "new doc",
        "docs/existing.md": "template version",
      },
      destFiles: { "docs/existing.md": "downstream version" },
    });
    expect(result.read("docs/new.md")).toBe("new doc");
    expect(result.read("docs/existing.md")).toBe("downstream version");
  });
});

describe("skip-if-modified strategy", () => {
  const rule: SyncRule = {
    id: "middleware",
    source: "middleware.ts",
    destination: "middleware.ts",
    strategy: "skip-if-modified",
  };

  it("leaves a downstream-modified file untouched", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { "middleware.ts": "template version" },
      destFiles: { "middleware.ts": "customized downstream" },
    });
    expect(result.read("middleware.ts")).toBe("customized downstream");
    expect(result.plan.changes).toEqual([]);
    expect(result.outcome("middleware").notes).toEqual([
      "Skipped (modified in downstream): middleware.ts",
    ]);
  });

  it("creates the file when missing downstream", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { "middleware.ts": "template version" },
    });
    expect(result.read("middleware.ts")).toBe("template version");
  });
});

describe("rename-if-present strategy", () => {
  const rule: SyncRule = {
    id: "auth-proxy",
    source: "proxy.ts",
    destination: "proxy.ts",
    legacyDestination: "middleware.ts",
    strategy: "rename-if-present",
  };

  it("renames a customized legacy file without replacing its contents", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { "proxy.ts": "template proxy" },
      destFiles: { "middleware.ts": "customized auth boundary" },
    });

    expect(result.exists("middleware.ts")).toBe(false);
    expect(result.read("proxy.ts")).toBe("customized auth boundary");
    expect(result.outcome("auth-proxy").notes).toEqual([
      "Renamed (preserved): middleware.ts -> proxy.ts",
    ]);
  });

  it("adds the template file when neither destination exists", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { "proxy.ts": "template proxy" },
    });

    expect(result.read("proxy.ts")).toBe("template proxy");
  });

  it("preserves an existing proxy", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { "proxy.ts": "template proxy" },
      destFiles: { "proxy.ts": "customized proxy" },
    });

    expect(result.read("proxy.ts")).toBe("customized proxy");
    expect(result.plan.changes).toEqual([]);
  });
});

describe("merge-env strategy", () => {
  const rule: SyncRule = {
    id: "env",
    source: ".env.example",
    destination: ".env.example",
    strategy: "merge-env",
  };

  it("adds new vars while preserving existing downstream values", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: {
        ".env.example": "# comment\nNEW_VAR=template\nSHARED_VAR=template\n",
      },
      destFiles: { ".env.example": "SHARED_VAR=downstream\n" },
    });
    const env = result.read(".env.example");
    expect(env).toContain("SHARED_VAR=downstream");
    expect(env).not.toContain("SHARED_VAR=template");
    expect(env).toContain("NEW_VAR=template");
  });

  it("copies the file wholesale when missing downstream", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { ".env.example": "A=1\n" },
    });
    expect(result.read(".env.example")).toBe("A=1\n");
  });
});

describe("repo-specific overrides", () => {
  const rule: SyncRule = {
    id: "config",
    source: "config.ts",
    destination: "config.ts",
    strategy: "replace",
  };

  it("skips rules listed in excludeRules", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { "config.ts": "template" },
      repoConfig: { excludeRules: ["config"] },
    });
    expect(result.outcome("config")).toMatchObject({
      status: "skipped",
      reason: "excluded for test-app",
    });
    expect(result.exists("config.ts")).toBe(false);
  });

  it("skips rules overridden to skip in syncRuleOverrides", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { "config.ts": "template" },
      repoConfig: { syncRuleOverrides: { config: { strategy: "skip" } } },
    });
    expect(result.outcome("config")).toMatchObject({
      status: "skipped",
      reason: "overridden to skip",
    });
    expect(result.exists("config.ts")).toBe(false);
  });

  it("applies a strategy override from syncRuleOverrides", () => {
    const result = runSync({
      rules: [{ ...rule, strategy: "skip-if-modified" }],
      sourceFiles: { "config.ts": "template" },
      destFiles: { "config.ts": "modified downstream" },
      repoConfig: { syncRuleOverrides: { config: { strategy: "replace" } } },
    });
    expect(result.read("config.ts")).toBe("template");
  });
});

describe("feature-gated rules", () => {
  const features = ["billing-stripe", "webmcp"];
  const shared: SyncRule = { id: "shared", source: "shared.ts", destination: "shared.ts", strategy: "replace" };
  const billing: SyncRule = {
    id: "billing",
    source: "billing.ts",
    destination: "billing.ts",
    strategy: "replace",
    features: ["billing-stripe"],
  };
  const sourceFiles = { "shared.ts": "shared", "billing.ts": "billing" };

  it("applies a rule when the repo has at least one of its features", () => {
    const result = runSync({
      rules: [{ ...billing, features: ["billing-stripe", "webmcp"] }],
      sourceFiles,
      features,
      repoConfig: { features: ["webmcp"] },
    });
    expect(result.outcome("billing")).toMatchObject({ status: "synced" });
    expect(result.read("billing.ts")).toBe("billing");
  });

  it.each([
    ["no features", {}],
    ["an empty features list", { features: [] }],
    ["only other features", { features: ["webmcp"] }],
  ])("skips a gated rule for a repo with %s but still syncs ungated rules", (_label, repoConfig) => {
    const result = runSync({ rules: [shared, billing], sourceFiles, features, repoConfig });
    expect(result.outcome("billing")).toMatchObject({
      status: "skipped",
      reason: "requires feature: billing-stripe",
    });
    expect(result.exists("billing.ts")).toBe(false);
    expect(result.read("shared.ts")).toBe("shared");
  });

  it("still requires the rule's profile when the repo has the feature", () => {
    const result = runSync({
      rules: [billing],
      sourceFiles,
      features,
      repoConfig: { profile: "agents-only", features: ["billing-stripe"] },
    });
    expect(result.outcome("billing")).toMatchObject({
      status: "skipped",
      reason: "outside agents-only profile",
    });
  });

  it.each([
    [{ repoConfig: { features: ["billing-strpe"] } }, "features for test-app names an unknown feature: billing-strpe"],
    [{ repoConfig: { features: "webmcp" } }, "features for test-app must be an array"],
    [{ rules: [{ ...billing, features: ["web-mcp"] }] }, "features for [billing] names an unknown feature: web-mcp"],
    [{ rules: [billing], features: undefined }, "features for [billing] names an unknown feature: billing-stripe"],
  ])("rejects unknown features: %j", (options, message) => {
    expect(() => runSync({ rules: [shared], sourceFiles, features, ...options })).toThrow(message);
  });

  it.each([[[true]], ["webmcp"]])("rejects a manifest features list that is not strings: %j", (known) => {
    expect(() =>
      runSync({
        rules: [{ ...billing, features: [true] as unknown as string[] }],
        sourceFiles,
        features: known as unknown as string[],
        repoConfig: { features: [true] },
      })
    ).toThrow("Manifest features must be an array of strings");
  });

  it("writes nothing when a feature name is unknown", () => {
    const { sourceDir, destDir, manifest, repo } = setup({
      rules: [shared, billing],
      sourceFiles,
      features,
      repoConfig: { features: ["billing-strpe"] },
    });
    expect(() => planSync({ source: sourceDir, destination: destDir, manifest, repo })).toThrow("unknown feature");
    expect(fs.readdirSync(destDir)).toEqual([]);
  });
});

describe("feature blocks", () => {
  const features = ["billing-stripe", "webmcp"];
  const http: SyncRule & { featureBlocks: boolean } = {
    id: "http",
    source: "http.ts",
    destination: "http.ts",
    strategy: "skip-if-modified",
    featureBlocks: true,
  };
  const marked = [
    "import { a } from \"a\";",
    "// feature:billing-stripe:start",
    "import { stripe } from \"stripe\";",
    "// feature:billing-stripe:end",
    "export default a;",
    "",
  ].join("\n");
  const plain = "import { a } from \"a\";\nexport default a;\n";

  it("drops a block for a repo without its feature", () => {
    const result = runSync({ rules: [http], sourceFiles: { "http.ts": marked }, features });
    expect(result.read("http.ts")).toBe(plain);
  });

  it("keeps the block, markers included, for a repo with the feature", () => {
    const result = runSync({
      rules: [http],
      sourceFiles: { "http.ts": marked },
      features,
      repoConfig: { features: ["billing-stripe"] },
    });
    expect(result.read("http.ts")).toBe(marked);
  });

  it("skips a billing app whose existing file lacks the block", () => {
    const result = runSync({
      rules: [http],
      sourceFiles: { "http.ts": marked },
      destFiles: { "http.ts": plain },
      features,
      repoConfig: { features: ["billing-stripe"] },
    });
    // Without the block the file differs from what this repo should get, so
    // skip-if-modified leaves it for the app to edit by hand.
    expect(result.read("http.ts")).toBe(plain);
    expect(result.outcome("http").notes).toEqual(["Skipped (modified in downstream): http.ts"]);
  });

  it("leaves marker-looking text alone in rules without featureBlocks", () => {
    const result = runSync({
      rules: [{ ...http, featureBlocks: false }],
      sourceFiles: { "http.ts": marked },
      features,
    });
    expect(result.read("http.ts")).toBe(marked);
  });

  it.each([
    ["an unknown feature", "// feature:billing-strpe:start\nx\n// feature:billing-strpe:end\n", "marks an unknown feature block: billing-strpe"],
    ["an unclosed block", "// feature:webmcp:start\nx\n", "never closes feature block webmcp"],
    ["a nested block", "// feature:webmcp:start\n// feature:billing-stripe:start\n", "opens feature block billing-stripe inside webmcp"],
    ["a stray end", "// feature:webmcp:end\n", "closes feature block webmcp that is not open"],
  ])("rejects %s and writes nothing", (_label, source, message) => {
    const { sourceDir, destDir, manifest, repo } = setup({
      rules: [http],
      sourceFiles: { "http.ts": source },
      features,
    });
    expect(() => planSync({ source: sourceDir, destination: destDir, manifest, repo })).toThrow(message);
    expect(fs.readdirSync(destDir)).toEqual([]);
  });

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
});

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

describe("merge-json-keys strategy", () => {
  const rule: SyncRule = {
    id: "convex-ai-files-config",
    source: "convex.json",
    destination: "convex.json",
    strategy: "merge-json-keys",
    keys: ["aiFiles"],
  };
  const templateConvexJson = JSON.stringify(
    { functions: "convex", aiFiles: { enabled: false } },
    null,
    2
  );

  it("sets the listed keys and keeps every other app setting", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { "convex.json": templateConvexJson },
      destFiles: {
        "convex.json": JSON.stringify({
          functions: "backend",
          node: { externalPackages: ["sharp"] },
          aiFiles: { enabled: true, skills: { agents: ["codex"] } },
        }),
      },
    });
    expect(JSON.parse(result.read("convex.json"))).toEqual({
      functions: "backend",
      node: { externalPackages: ["sharp"] },
      aiFiles: { enabled: false },
    });
  });

  it("creates the file from the template when the app has none", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { "convex.json": templateConvexJson },
    });
    expect(result.read("convex.json")).toBe(templateConvexJson);
  });

  it("leaves an up-to-date file byte-identical", () => {
    const current = '{"functions":"convex","aiFiles":{"enabled":false}}';
    const result = runSync({
      rules: [rule],
      sourceFiles: { "convex.json": templateConvexJson },
      destFiles: { "convex.json": current },
    });
    expect(result.read("convex.json")).toBe(current);
  });

  it("warns and skips a destination that isn't valid JSON", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { "convex.json": templateConvexJson },
      destFiles: { "convex.json": "{ not json" },
    });
    expect(result.read("convex.json")).toBe("{ not json");
    expect(result.outcome("convex-ai-files-config").warnings).toEqual([
      "Could not parse JSON, skipping: convex.json",
    ]);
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
});

describe("merge-scripts-package-json strategy", () => {
  const rule: SyncRule = {
    id: "package-scripts",
    source: "package.json",
    destination: "package.json",
    strategy: "merge-scripts-package-json",
    excludedScripts: ["lint"],
  };

  const templatePackageJson = JSON.stringify(
    {
      private: true,
      scripts: {
        dev: "next dev --turbopack",
        lint: "eslint .",
        "dev:all": "concurrently next convex",
        "convex:migrate": "npx convex run migrations:runMigrations",
      },
      dependencies: { next: "^15.0.0", convex: "^1.32.0" },
    },
    null,
    2
  );

  it("adds shared scripts, overwrites shared keys, and preserves excluded scripts", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { "package.json": templatePackageJson },
      destFiles: {
        "package.json": JSON.stringify(
          {
            name: "stonks",
            scripts: {
              dev: "next dev",
              lint: "next lint",
              "app-only:task": "tsx scripts/custom.ts",
            },
            dependencies: { next: "^14.0.0", "app-only-dep": "^1.0.0" },
          },
          null,
          2
        ),
      },
    });
    const merged = JSON.parse(result.read("package.json"));
    expect(merged.scripts["dev:all"]).toBe("concurrently next convex");
    expect(merged.scripts["convex:migrate"]).toBe(
      "npx convex run migrations:runMigrations"
    );
    expect(merged.scripts.dev).toBe("next dev --turbopack");
    expect(merged.scripts.lint).toBe("next lint");
    expect(merged.scripts["app-only:task"]).toBe("tsx scripts/custom.ts");
  });

  it("never touches fields other than scripts", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { "package.json": templatePackageJson },
      destFiles: {
        "package.json": JSON.stringify(
          {
            name: "stonks",
            version: "0.1.0",
            scripts: { dev: "next dev" },
            dependencies: { next: "^14.0.0", "app-only-dep": "^1.0.0" },
            devDependencies: { tsx: "^4.0.0" },
          },
          null,
          2
        ),
      },
    });
    const merged = JSON.parse(result.read("package.json"));
    expect(merged.name).toBe("stonks");
    expect(merged.version).toBe("0.1.0");
    expect(merged.dependencies).toEqual({
      next: "^14.0.0",
      "app-only-dep": "^1.0.0",
    });
    expect(merged.devDependencies).toEqual({ tsx: "^4.0.0" });
    expect(merged.private).toBeUndefined();
  });

  it("handles a destination with no scripts block", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { "package.json": templatePackageJson },
      destFiles: { "package.json": JSON.stringify({ name: "stonks" }) },
    });
    const merged = JSON.parse(result.read("package.json"));
    expect(merged.name).toBe("stonks");
    expect(merged.scripts["dev:all"]).toBe("concurrently next convex");
  });

  it("leaves the file byte-identical when scripts are already up to date", () => {
    const alreadyMerged = JSON.stringify(
      {
        name: "stonks",
        scripts: JSON.parse(templatePackageJson).scripts,
      },
      null,
      4 // formatting differs from the merged JSON; must still be left alone
    );
    const result = runSync({
      rules: [rule],
      sourceFiles: { "package.json": templatePackageJson },
      destFiles: { "package.json": alreadyMerged },
    });
    expect(result.read("package.json")).toBe(alreadyMerged);
    expect(result.plan.changes).toEqual([]);
  });

  it("never creates a package.json in a repo that has none", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { "package.json": templatePackageJson },
    });
    expect(result.exists("package.json")).toBe(false);
    expect(result.outcome("package-scripts").warnings).toEqual([
      "Destination package.json not found, skipping: package.json",
    ]);
  });

  it("warns and continues when the destination is invalid JSON", () => {
    const result = runSync({
      rules: [
        rule,
        {
          id: "after",
          source: "after.txt",
          destination: "after.txt",
          strategy: "replace",
        },
      ],
      sourceFiles: {
        "package.json": templatePackageJson,
        "after.txt": "still ran",
      },
      destFiles: { "package.json": "not json {{{" },
    });
    expect(result.read("package.json")).toBe("not json {{{");
    expect(result.outcome("package-scripts").warnings).toEqual([
      "Could not parse package.json, skipping: package.json",
    ]);
    expect(result.read("after.txt")).toBe("still ran");
  });
});

describe("merge-scripts-package-json package versions", () => {
  const rule: SyncRule = {
    id: "package-scripts",
    source: "package.json",
    destination: "package.json",
    strategy: "merge-scripts-package-json",
    packages: ["next", "eslint-config-next", "react"],
  };

  const templatePackageJson = JSON.stringify({
    scripts: { dev: "next dev" },
    dependencies: { next: "^16.4.3", react: "^19.1.3", convex: "^1.32.0" },
    devDependencies: { "eslint-config-next": "^16.4.3" },
  });

  function syncPackageJson(app: Record<string, unknown>): RunSyncResult {
    return runSync({
      rules: [rule],
      sourceFiles: { "package.json": templatePackageJson },
      destFiles: { "package.json": JSON.stringify({ scripts: { dev: "next dev" }, ...app }) },
    });
  }

  it("raises listed packages that are behind the template and leaves other dependencies alone", () => {
    const result = syncPackageJson({
      dependencies: { next: "^16.3.0", react: "^19.1.3", convex: "^1.20.0", stripe: "^18.0.0" },
      devDependencies: { "eslint-config-next": "16.3.0", tsx: "^4.0.0" },
    });
    const merged = JSON.parse(result.read("package.json"));
    expect(merged.dependencies).toEqual({ next: "^16.4.3", react: "^19.1.3", convex: "^1.20.0", stripe: "^18.0.0" });
    expect(merged.devDependencies).toEqual({ "eslint-config-next": "^16.4.3", tsx: "^4.0.0" });
    expect(result.outcome("package-scripts").notes).toEqual([
      "Raised next from ^16.3.0 to ^16.4.3",
      "Raised eslint-config-next from 16.3.0 to ^16.4.3",
    ]);
  });

  it("never lowers an app that is ahead of the template", () => {
    const result = syncPackageJson({ dependencies: { next: "^16.5.0", react: "~19.2.0" } });
    expect(JSON.parse(result.read("package.json")).dependencies).toEqual({ next: "^16.5.0", react: "~19.2.0" });
    expect(result.plan.changes).toEqual([]);
  });

  it("never adds a listed package the app does not have", () => {
    const result = syncPackageJson({ dependencies: { next: "^16.3.0" } });
    const merged = JSON.parse(result.read("package.json"));
    expect(merged.dependencies).toEqual({ next: "^16.4.3" });
    expect(merged.devDependencies).toBeUndefined();
  });

  it("keeps a package in the block the app uses", () => {
    const result = syncPackageJson({ dependencies: { "eslint-config-next": "^16.0.0" } });
    const merged = JSON.parse(result.read("package.json"));
    expect(merged.dependencies).toEqual({ "eslint-config-next": "^16.4.3" });
    expect(merged.devDependencies).toBeUndefined();
  });

  it("warns and leaves a range it cannot compare", () => {
    const result = syncPackageJson({ dependencies: { next: "canary", react: ">=18" } });
    expect(JSON.parse(result.read("package.json")).dependencies).toEqual({ next: "canary", react: ">=18" });
    expect(result.outcome("package-scripts").warnings).toEqual([
      "Cannot compare next versions (canary vs template ^16.4.3), leaving dependencies unchanged",
      "Cannot compare react versions (>=18 vs template ^19.1.3), leaving dependencies unchanged",
    ]);
  });

  it("raises a prerelease of the template's version to the stable release", () => {
    const result = syncPackageJson({ dependencies: { next: "16.4.3-canary.0", react: "19.2.0-rc.1" } });
    expect(JSON.parse(result.read("package.json")).dependencies).toEqual({ next: "^16.4.3", react: "19.2.0-rc.1" });
    expect(result.outcome("package-scripts").notes).toEqual(["Raised next from 16.4.3-canary.0 to ^16.4.3"]);
  });

  it("warns when app and template use different prereleases of one version", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { "package.json": JSON.stringify({ dependencies: { next: "16.5.0-canary.2" } }) },
      destFiles: { "package.json": JSON.stringify({ dependencies: { next: "16.5.0-canary.1" } }) },
    });
    expect(JSON.parse(result.read("package.json")).dependencies).toEqual({ next: "16.5.0-canary.1" });
    expect(result.outcome("package-scripts").warnings).toEqual([
      "Cannot compare next versions (16.5.0-canary.1 vs template 16.5.0-canary.2), leaving dependencies unchanged",
    ]);
  });

  it("does not raise versions for packages left out of the rule", () => {
    const result = runSync({
      rules: [{ ...rule, packages: undefined }],
      sourceFiles: { "package.json": templatePackageJson },
      destFiles: { "package.json": JSON.stringify({ scripts: { dev: "next dev" }, dependencies: { next: "^16.3.0" } }) },
    });
    expect(JSON.parse(result.read("package.json")).dependencies).toEqual({ next: "^16.3.0" });
  });

  it("lists only packages the template depends on", () => {
    const template = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../package.json"), "utf8"));
    const packages = MANIFEST.syncRules.find((entry) => entry.id === "package-scripts")?.packages ?? [];
    expect(packages.length).toBeGreaterThan(0);
    for (const name of packages) {
      expect(template.dependencies?.[name] ?? template.devDependencies?.[name], name).toBeDefined();
    }
  });
});

describe("Sync Plan guarantees", () => {
  const replace = (id: string, file: string): SyncRule => ({
    id,
    source: file,
    destination: file,
    strategy: "replace",
  });

  it("writes nothing when a later rule fails to plan", () => {
    const { sourceDir, destDir, manifest, repo } = setup({
      rules: [
        replace("first", "first.txt"),
        {
          id: "auth-proxy",
          source: "proxy.ts",
          destination: "proxy.ts",
          legacyDestination: "middleware.ts",
          strategy: "rename-if-present",
        },
      ],
      sourceFiles: { "first.txt": "template", "proxy.ts": "template proxy" },
      destFiles: { "proxy.ts": "proxy", "middleware.ts": "middleware" },
    });
    expect(() =>
      planSync({ source: sourceDir, destination: destDir, manifest, repo })
    ).toThrow("Both destination and legacy destination exist");
    expect(fs.existsSync(path.join(destDir, "first.txt"))).toBe(false);
  });

  it("rejects an unknown strategy instead of skipping the rule", () => {
    expect(() =>
      runSync({ rules: [{ ...replace("assets", "assets/"), strategy: "mirror" }] })
    ).toThrow("Unknown strategy for [assets]: mirror");
  });

  it("rejects two rules that target the same path", () => {
    expect(() =>
      runSync({
        rules: [
          replace("one", "shared.txt"),
          { ...replace("two", "shared.txt"), strategy: "merge-add-only" },
        ],
        sourceFiles: { "shared.txt": "a" },
      })
    ).toThrow("Sync rules [one] and [two] both target shared.txt");
  });

  it.each([
    [
      { excludeRules: ["tailwind-confg"] },
      "excludeRules for test-app names an unknown rule: tailwind-confg",
    ],
    [
      { syncRuleOverrides: { "ui-component": { strategy: "skip" } } },
      "syncRuleOverrides for test-app names an unknown rule: ui-component",
    ],
    [
      { syncRuleOverrides: { config: { strategy: "merge-add-onyl" } } },
      "sets an unknown strategy on [config]: merge-add-onyl",
    ],
    [
      { syncRuleOverrides: { config: { stratgey: "merge-add-only" } } },
      "syncRuleOverrides for test-app has unknown fields on [config]: stratgey",
    ],
    [
      { syncRuleOverrides: { config: {} } },
      "syncRuleOverrides for test-app has no strategy on [config]",
    ],
    [{ profile: "full" }, "Unknown sync profile for test-app: full"],
  ])("rejects repo config typos: %j", (repoConfig, message) => {
    expect(() =>
      runSync({ rules: [replace("config", "config.ts")], repoConfig })
    ).toThrow(message);
  });

  it("accepts every configured downstream repo against the real manifest", () => {
    for (const repo of DOWNSTREAM_REPOS.repositories) {
      expect(() => validateConfig(MANIFEST, repo)).not.toThrow();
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
    expect(() => validateConfig({ syncRules }, { repo: "test-app" })).not.toThrow();
  });

  it("refuses to write through a downstream symlink", () => {
    const { sourceDir, destDir, manifest, repo } = setup({
      rules: [
        {
          id: "ui",
          source: "components/ui/",
          destination: "components/ui/",
          strategy: "merge",
        },
      ],
      sourceFiles: { "components/ui/button.tsx": "template" },
    });
    const outside = path.join(sandbox, "outside");
    fs.mkdirSync(outside);
    fs.mkdirSync(path.join(destDir, "components"));
    fs.symlinkSync(outside, path.join(destDir, "components/ui"));
    expect(() =>
      planSync({ source: sourceDir, destination: destDir, manifest, repo })
    ).toThrow("Managed path is a symlink");
    expect(fs.readdirSync(outside)).toEqual([]);
  });

  it("rejects include entries that escape the rule's directory", () => {
    expect(() =>
      runSync({
        rules: [
          {
            id: "scripts",
            source: "scripts/",
            destination: "scripts/",
            strategy: "merge",
            include: ["../secret"],
          },
        ],
        sourceFiles: { "scripts/dev.sh": "dev", secret: "secret" },
      })
    ).toThrow("Invalid managed path");
  });

  it("keeps the template's executable bit on new files and the downstream mode on updates", () => {
    const { sourceDir, destDir, manifest, repo } = setup({
      rules: [replace("build", "build.sh"), replace("dev", "dev.sh")],
      sourceFiles: {
        "build.sh": "#!/bin/sh\nnew\n",
        "dev.sh": "#!/bin/sh\nnew\n",
      },
      destFiles: { "dev.sh": "#!/bin/sh\nold\n" },
    });
    fs.chmodSync(path.join(sourceDir, "build.sh"), 0o755);
    fs.chmodSync(path.join(destDir, "dev.sh"), 0o700);
    const plan = planSync({ source: sourceDir, destination: destDir, manifest, repo });
    applyChanges(destDir, plan.changes);
    const mode = (file: string): number =>
      fs.statSync(path.join(destDir, file)).mode & 0o777;
    expect(mode("build.sh")).toBe(0o755);
    expect(mode("dev.sh")).toBe(0o700);
    expect(fs.readFileSync(path.join(destDir, "dev.sh"), "utf8")).toBe(
      "#!/bin/sh\nnew\n"
    );
  });

  it("treats a global exclude ending in / as a directory", () => {
    const result = runSync({
      rules: [
        { id: "convex", source: "convex/", destination: "convex/", strategy: "merge" },
      ],
      sourceFiles: {
        "convex/_generated/api.js": "generated",
        "convex/http.ts": "http",
      },
      globalExcludes: ["convex/_generated/"],
    });
    expect(result.exists("convex/_generated/api.js")).toBe(false);
    expect(result.read("convex/http.ts")).toBe("http");
  });

  it("plans no changes when Base Stack syncs onto itself", () => {
    const root = path.resolve(__dirname, "../..");
    const repo = DOWNSTREAM_REPOS.repositories.find(
      (entry) => entry.repo === "stonks"
    )!;
    const plan = planSync({ source: root, destination: root, manifest: MANIFEST, repo });
    expect(plan.changes).toEqual([]);
  });
});

describe("sync-to-repo CLI", () => {
  function writeConfig(
    manifest: unknown,
    repo: Record<string, unknown>
  ): { manifestPath: string; reposPath: string } {
    const manifestPath = path.join(sandbox, "manifest.json");
    const reposPath = path.join(sandbox, "repos.json");
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    fs.writeFileSync(reposPath, JSON.stringify({ repositories: [repo] }));
    return { manifestPath, reposPath };
  }

  it("prints the plan and writes it", () => {
    const { sourceDir, destDir, manifest, repo } = setup({
      rules: [
        { id: "config", source: "config.ts", destination: "config.ts", strategy: "replace" },
        { id: "skipped", source: "x.ts", destination: "x.ts", strategy: "replace" },
      ],
      sourceFiles: { "config.ts": "template" },
      repoConfig: { excludeRules: ["skipped"] },
    });
    const { manifestPath, reposPath } = writeConfig(manifest, repo);
    const output = execFileSync(
      process.execPath,
      [CLI, sourceDir, destDir, manifestPath, reposPath, "test-app"],
      { encoding: "utf8" }
    );
    expect(output).toContain("SYNC: [config] (strategy: replace)\n  Write: config.ts");
    expect(output).toContain("SKIP: [skipped] excluded for test-app");
    expect(fs.readFileSync(path.join(destDir, "config.ts"), "utf8")).toBe("template");
  });

  it("exits non-zero and writes nothing on a planning error", () => {
    const { sourceDir, destDir, manifest } = setup({
      rules: [
        { id: "config", source: "config.ts", destination: "config.ts", strategy: "replace" },
      ],
      sourceFiles: { "config.ts": "template" },
    });
    const { manifestPath, reposPath } = writeConfig(manifest, {
      repo: "test-app",
      excludeRules: ["typo"],
    });
    expect(() =>
      execFileSync(
        process.execPath,
        [CLI, sourceDir, destDir, manifestPath, reposPath, "test-app"],
        { stdio: "pipe" }
      )
    ).toThrow(/excludeRules for test-app names an unknown rule: typo/);
    expect(fs.existsSync(path.join(destDir, "config.ts"))).toBe(false);
  });
});

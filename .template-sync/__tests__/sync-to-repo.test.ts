// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const SCRIPT = path.resolve(__dirname, "../scripts/sync-to-repo.sh");
const MANIFEST = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../sync-manifest.json"), "utf8")
) as { syncRules: SyncRule[] };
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
}

interface RunSyncOptions {
  rules: SyncRule[];
  sourceFiles?: Record<string, string>;
  destFiles?: Record<string, string>;
  globalExcludes?: string[];
  repoConfig?: Record<string, unknown>;
}

interface RunSyncResult {
  output: string;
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

function runSync(options: RunSyncOptions): RunSyncResult {
  const runDir = fs.mkdtempSync(path.join(sandbox, "run-"));
  const sourceDir = path.join(runDir, "source");
  const destDir = path.join(runDir, "dest");
  fs.mkdirSync(sourceDir, { recursive: true });
  fs.mkdirSync(destDir, { recursive: true });

  writeFiles(sourceDir, options.sourceFiles ?? {});
  writeFiles(destDir, options.destFiles ?? {});

  const manifestPath = path.join(runDir, "sync-manifest.json");
  fs.writeFileSync(
    manifestPath,
    JSON.stringify({
      version: "test",
      syncRules: options.rules,
      globalExcludes: options.globalExcludes ?? [],
    })
  );

  const reposConfigPath = path.join(runDir, "downstream-repos.json");
  fs.writeFileSync(
    reposConfigPath,
    JSON.stringify({
      repositories: [
        {
          name: "test-app",
          owner: "test-owner",
          repo: "test-app",
          enabled: true,
          ...(options.repoConfig ?? {}),
        },
      ],
    })
  );

  const targetRepo =
    typeof options.repoConfig?.repo === "string"
      ? options.repoConfig.repo
      : "test-app";
  const output = execFileSync(
    "bash",
    [SCRIPT, sourceDir, destDir, manifestPath, reposConfigPath, targetRepo],
    { encoding: "utf8" }
  );

  return {
    output,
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
    expect(result.output).toContain("WARNING: Source file not found");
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
    expect(result.output).toContain("Skipped (modified in downstream)");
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
    expect(result.output).toContain("Renamed (preserved)");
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
    expect(result.output).toContain("Preserved (exists)");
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

describe("mirror strategy", () => {
  const rule: SyncRule = {
    id: "assets",
    source: "assets/",
    destination: "assets/",
    strategy: "mirror",
  };

  it("copies everything and deletes downstream-only files", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { "assets/logo.svg": "logo" },
      destFiles: { "assets/stale.svg": "stale" },
    });
    expect(result.read("assets/logo.svg")).toBe("logo");
    expect(result.exists("assets/stale.svg")).toBe(false);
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
    expect(result.output).toContain("SKIP: [config] excluded for test-app");
    expect(result.exists("config.ts")).toBe(false);
  });

  it("skips rules overridden to skip in syncRuleOverrides", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { "config.ts": "template" },
      repoConfig: { syncRuleOverrides: { config: { strategy: "skip" } } },
    });
    expect(result.output).toContain("SKIP: [config] overridden to skip");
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

describe("Eunomia sync policy", () => {
  const eunomiaConfig = DOWNSTREAM_REPOS.repositories.find(
    (repository) => repository.repo === "eunomia"
  );
  const rulesById = new Map(
    MANIFEST.syncRules.map((rule) => [rule.id, rule] as const)
  );

  it("skips the downstream-owned Tailwind configuration", () => {
    expect(eunomiaConfig).toBeDefined();
    const result = runSync({
      rules: [rulesById.get("tailwind-config")!],
      sourceFiles: { "tailwind.config.ts": "template palette" },
      destFiles: { "tailwind.config.ts": "Eunomia palette" },
      repoConfig: eunomiaConfig,
    });

    expect(result.read("tailwind.config.ts")).toBe("Eunomia palette");
    expect(result.output).toContain(
      "SKIP: [tailwind-config] excluded for eunomia"
    );
  });

  it("preserves existing UI components while adding new shared components", () => {
    expect(eunomiaConfig).toBeDefined();
    const result = runSync({
      rules: [rulesById.get("ui-components")!],
      sourceFiles: {
        "components/ui/button.tsx": "template button",
        "components/ui/new-component.tsx": "new shared component",
      },
      destFiles: { "components/ui/button.tsx": "Eunomia button" },
      repoConfig: eunomiaConfig,
    });

    expect(result.read("components/ui/button.tsx")).toBe("Eunomia button");
    expect(result.read("components/ui/new-component.tsx")).toBe(
      "new shared component"
    );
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
      4 // formatting differs from jq output; must still be left alone
    );
    const result = runSync({
      rules: [rule],
      sourceFiles: { "package.json": templatePackageJson },
      destFiles: { "package.json": alreadyMerged },
    });
    expect(result.read("package.json")).toBe(alreadyMerged);
    expect(result.output).toContain("Unchanged: package.json");
  });

  it("never creates a package.json in a repo that has none", () => {
    const result = runSync({
      rules: [rule],
      sourceFiles: { "package.json": templatePackageJson },
    });
    expect(result.exists("package.json")).toBe(false);
    expect(result.output).toContain(
      "WARNING: Destination package.json not found"
    );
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
    expect(result.output).toContain("WARNING: Could not parse package.json");
    expect(result.read("after.txt")).toBe("still ran");
  });
});

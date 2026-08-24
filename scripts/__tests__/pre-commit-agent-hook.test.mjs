import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, test } from "vitest";

const testDirectory = dirname(fileURLToPath(import.meta.url));
const hookPath = join(testDirectory, "..", "pre-commit-agent-hook.mjs");
const temporaryDirectories = [];

function runHook(payload, environment = {}) {
  return spawnHook(
    typeof payload === "string" ? payload : JSON.stringify(payload),
    environment,
  );
}

function spawnHook(input, environment) {
  return spawnSync(process.execPath, [hookPath], {
    input,
    encoding: "utf8",
    env: { ...process.env, ...environment },
  });
}

function createFailingNpm() {
  const directory = mkdtempSync(join(tmpdir(), "pre-commit-agent-hook-"));
  temporaryDirectories.push(directory);
  const npmPath = join(directory, "npm");
  writeFileSync(npmPath, "#!/bin/sh\nexit 1\n");
  chmodSync(npmPath, 0o755);
  return directory;
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("pre-commit agent hook", () => {
  test.each([
    {
      name: "Codex",
      payload: {
        hook_event_name: "PreToolUse",
        tool_name: "Bash",
        tool_input: { command: "git status" },
      },
    },
    {
      name: "Claude Code",
      payload: {
        hook_event_name: "PreToolUse",
        tool_name: "Bash",
        tool_input: { command: "git status" },
      },
    },
  ])("accepts the documented $name payload", ({ payload }) => {
    expect(runHook(payload).status).toBe(0);
  });

  test("blocks malformed JSON instead of failing open", () => {
    expect(runHook("not-json").status).toBe(2);
  });

  test("blocks a Bash payload with no command", () => {
    expect(
      runHook({
        hook_event_name: "PreToolUse",
        tool_name: "Bash",
        tool_input: {},
      }).status,
    ).toBe(2);
  });

  test.each([
    "git commit -m test",
    "git add -A && git commit -m test",
    "git -C /tmp/repo commit -m test",
    "FOO=bar git commit -m test",
    "env FOO=bar git commit -m test",
    "(git commit -m test)",
    "command git commit -m test",
    "printf '%s\\n' file | xargs git commit -m test",
  ])("maps a failed pre-deploy check to exit 2 for %s", (command) => {
    const fakeBinaryDirectory = createFailingNpm();
    const result = runHook(
      {
        hook_event_name: "PreToolUse",
        tool_name: "Bash",
        tool_input: { command },
      },
      { PATH: `${fakeBinaryDirectory}:${process.env.PATH}` },
    );

    expect(result.status).toBe(2);
  });

  test("does not mistake a quoted git commit for an invocation", () => {
    const fakeBinaryDirectory = createFailingNpm();
    const result = runHook(
      {
        hook_event_name: "PreToolUse",
        tool_name: "Bash",
        tool_input: { command: "echo '(git commit -m test)'" },
      },
      { PATH: `${fakeBinaryDirectory}:${process.env.PATH}` },
    );

    expect(result.status).toBe(0);
  });
});

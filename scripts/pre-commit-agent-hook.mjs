#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const shellBoundary = String.raw`(?:^|(?:&&|\|\||;|\||\n)\s*)`;
const shellWord = String.raw`(?:"[^"]*"|'[^']*'|[^\s;&|()]+)`;
const assignment = String.raw`[A-Za-z_][A-Za-z0-9_]*=${shellWord}`;
const gitExecutable = String.raw`(?:git|/usr/bin/git)`;
const gitGlobalOptions = String.raw`(?:\s+(?:-C\s+${shellWord}|-c\s+${shellWord}))*`;
const gitCommit = String.raw`${gitExecutable}${gitGlobalOptions}\s+commit(?:\s|$|\))`;
const commandPrefixes = String.raw`(?:${assignment}\s+)*(?:(?:/usr/bin/)?env(?:\s+(?:-[^\s;&|()]+|${assignment}))*\s+)?(?:command\s+)?`;

const gitCommitPatterns = [
  new RegExp(
    String.raw`${shellBoundary}\s*(?:\(\s*)?${commandPrefixes}${gitCommit}`,
  ),
  new RegExp(
    String.raw`${shellBoundary}\s*(?:\(\s*)?xargs(?:\s+(?!${gitExecutable}(?:\s|$))${shellWord})*\s+${gitCommit}`,
  ),
];

export function containsGitCommit(command) {
  const quoteSafeCommand = maskQuotedContent(command);
  return gitCommitPatterns.some((pattern) => pattern.test(quoteSafeCommand));
}

function maskQuotedContent(command) {
  let quote;
  let escaped = false;

  return [...command]
    .map((character) => {
      if (escaped) {
        escaped = false;
        return quote ? "_" : character;
      }
      if (character === "\\" && quote !== "'") {
        escaped = true;
        return quote ? "_" : character;
      }
      if (character === quote) {
        quote = undefined;
        return character;
      }
      if (!quote && (character === "'" || character === '"')) {
        quote = character;
        return character;
      }
      return quote ? "_" : character;
    })
    .join("");
}

async function main() {
  let input = "";

  for await (const chunk of process.stdin) {
    input += chunk;
  }

  let payload;
  try {
    payload = JSON.parse(input);
  } catch {
    blockCommit("Unable to parse agent hook input.");
    return;
  }

  const command = payload?.tool_input?.command;
  if (typeof command !== "string") {
    blockCommit(
      "Agent Bash hook input did not contain tool_input.command; refusing to bypass pre-commit validation.",
    );
    return;
  }

  if (!containsGitCommit(command)) {
    return;
  }

  const repositoryRoot = fileURLToPath(new URL("../", import.meta.url));
  const result = spawnSync("npm", ["run", "pre-deploy"], {
    cwd: repositoryRoot,
    stdio: "inherit",
  });

  if (result.error) {
    blockCommit(`Unable to run pre-deploy validation: ${result.error.message}`);
    return;
  }

  if (result.status !== 0) {
    blockCommit("Pre-deploy validation failed; blocking git commit.");
  }
}

function blockCommit(message) {
  console.error(message);
  // Both Codex and Claude Code use exit 2 to block a PreToolUse invocation.
  process.exitCode = 2;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await main();
}

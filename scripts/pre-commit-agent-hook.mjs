#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const gitCommitPattern = new RegExp(
  String.raw`(?:^|(?:&&|\|\||;|\n)\s*)\s*(?:git|/usr/bin/git)(?:\s+(?:-C\s+(?:"[^"]*"|'[^']*'|[^\s;&|]+)|-c\s+[^\s;&|]+))*\s+commit(?:\s|$)`,
);

export function containsGitCommit(command) {
  return gitCommitPattern.test(command);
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
    console.error("Unable to parse agent hook input.");
    process.exitCode = 1;
    return;
  }

  const command = payload?.tool_input?.command;
  if (typeof command !== "string" || !containsGitCommit(command)) {
    return;
  }

  const repositoryRoot = fileURLToPath(new URL("../", import.meta.url));
  const result = spawnSync("npm", ["run", "pre-deploy"], {
    cwd: repositoryRoot,
    stdio: "inherit",
  });

  if (result.error) {
    console.error(result.error.message);
    process.exitCode = 1;
    return;
  }

  process.exitCode = result.status ?? 1;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await main();
}

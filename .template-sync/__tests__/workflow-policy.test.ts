// @vitest-environment node
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const reviewWorkflowPath = path.resolve(
  __dirname,
  "../../.github/workflows/claude-code-review.yml"
);

describe("Claude review workflow policy", () => {
  it("does not exclude template-sync pull requests", () => {
    const workflow = fs.readFileSync(reviewWorkflowPath, "utf8");

    expect(workflow).toContain("pull_request:");
    expect(workflow).not.toMatch(
      /startsWith\(github\.head_ref, ['"]template-sync\//
    );
  });
});

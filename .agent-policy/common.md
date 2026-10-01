## Shared engineering workflow

These defaults come from Base Stack's `.agent-policy/common.md`. App-specific
instructions and explicit exceptions below refine them. Edit shared defaults in
Base Stack and distribute them through template-sync; do not edit managed blocks.

- Keep work limited to the requested task. Research and planning do not imply code
  changes, commits, publishing evidence, or opening a PR.
- For implementation, use a task branch and an isolated checkout when concurrent
  work requires it. Reuse the current task's Codex-, Claude-, or Cursor-managed
  worktree instead of creating another. Never modify another task's uncommitted
  work. Follow the repository's branch conventions; Codex uses `codex/` by default.
- Check overlapping changes before editing. Resolve routine overlap when ownership
  is clear; ask only when proceeding would disturb someone else's work.
- Run the app's documented checks appropriate to the change. Verify behavior and
  report actual results, including anything that could not be tested. Capture the
  old failure before a fix when useful. UI changes may need visual evidence;
  backend changes may need tests, output comparisons, or measured results.
- Keep dev-server ports and database deployments distinct across tasks. A Git
  worktree does not isolate external services.
- When delivering a PR, explain the change, validation, and remaining limitations.
  Use the repo's configured base branch. Do not merge unless asked.

## Repository skill routing

The skills below are unmodified copies from `michaelshimeles/skills`, pinned in
`.agent-policy/sources.lock.json`. Use the paths under **this repository's**
`.agents/skills/` to select them. `.claude/skills/` contains generated copies.
These repository defaults determine when a workflow applies; a vendored skill
does not expand the user's request or authorize additional external actions.

| Skill | When to use it here |
| --- | --- |
| `new-feature` | Starting implementation that needs a new task checkout. Reuse an existing task worktree and its assigned branch. |
| `code-structure` | Extracting repeated operational logic. Preserve the app's framework and transaction boundaries. |
| `evidence-driven-testing` | Verifying behavior with reproducible evidence. Choose UI recording, headless checks, or non-UI output to fit the change. |
| `before-and-after` | Comparing visible UI behavior. Establish the before/after environments and evidence destination before uploading. |
| `greploop` | Disabled by default. Run only when the user explicitly requests a Greptile review-and-fix loop. |
| `greploop-apps` | Disabled by default. Run only when the user explicitly requests the large-PR Greptile review-and-fix loop. |
| `unslop` | Editing text written for people. Load `.agents/skills/unslop/SKILL.md` from this repository. |

If a global skill has the same name, use the repository path above for this
project. Do not remove, disable, or modify the user's global skill. Other repos
continue to use their own or global skills. Do not assume duplicate skill names
automatically override or merge.

Automatic Greptile PR reviews do not authorize a review-and-fix loop. Installing
the GitHub App or syncing its configuration does not enable either loop skill.
Keep the app's configured review tools running unless the user requests a change.
Public evidence uploads have no default destination. Preserve the vendored skill
files; put repository-specific workflow decisions in the app-owned instructions
below.

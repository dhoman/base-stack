<!-- managed:common:start -->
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
<!-- managed:common:end -->

<!-- managed:base-stack:start -->
## Base Stack conventions

- Use strict TypeScript with explicit function return types. Follow Next.js App
  Router conventions. Group imports as React/Next.js, external libraries,
  components, then utilities. Use `@/` path aliases.
- Use PascalCase component names and camelCase functions and variables. Prefer
  small components with clear responsibilities. Use the repository's ESLint rules.
- Use Tailwind utilities and shadcn/ui components with the New York variant.
- Handle recoverable failures with appropriate error messages; do not swallow
  exceptions or add redundant try/catch blocks.
- Clerk authenticates the browser's direct Convex subscriptions and mutations
  using the `convex` JWT template. Convex derives the caller from the verified
  identity; never trust a client-provided user ID as the authenticated caller.
  Use the shared helpers in `convex/lib/auth.ts` for identity, profiles, and
  service keys, and `requireCapability` from `convex/lib/capabilities.ts` for
  authorization, rather than reading `ctx.auth` directly.
- The Next.js proxy and `auth()` guard routes. Enforce data authorization in
  Convex as well. `CLERK_JWT_ISSUER_DOMAIN` configures the trusted issuer.
- Backend code lives in `convex/`, schema and indexes in `convex/schema.ts`, and
  migrations in `convex/migrations.ts`. Use the generated server wrappers and
  preserve query, mutation, and action boundaries. Generic service-layer advice
  must not move transactional database work into actions or bypass auth helpers.
- When working on Convex, read `convex/_generated/ai/guidelines.md` if present and
  the app's relevant Convex instructions and skills. Do not edit generated files.
- Convex AI files are off in `convex.json` (`aiFiles.enabled: false`). Do not
  run `npx convex ai-files install` or `enable`, even when a Convex skill
  recommends it: it installs Convex skills built for other stacks, such as
  Convex Auth, `@convex-dev/stripe` and new-app scaffolds. Use Clerk for
  authentication and the app's billing feature for payments.
- Read the app's setup documentation and `package.json` for its commands and
  environment. App-specific architecture and explicit exceptions below refine
  these shared conventions.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
<!-- managed:base-stack:end -->

# Base Stack agent instructions

## Commands and checks

- `npm run dev` starts Next.js only.
- `npm run dev:all` starts Next.js and the Convex watcher and is preferred for app development.
- `npm run build` builds the production app; `npm run start` serves it.
- `npm run lint`, `npm run typecheck`, and `npm run test:run` are the verification checks.
- `npm run agents:sync` regenerates managed instruction sections and Claude skill copies.
- `npm run agents:check` checks source hashes, generated files, and managed instruction sections without writing.

## Template ownership

Shared agent workflow lives in `.agent-policy/common.md`; shared stack conventions
live in `.agent-policy/base-stack.md`. Edit those source files, then run
`npm run agents:sync`. Keep Base Stack-only instructions outside the managed blocks.
See `.agent-policy/README.md` for profiles, downstream migration, and skill updates.

The seven workflow skills recorded in `.agent-policy/sources.lock.json` are
vendored unchanged. Do not edit them or their generated `.claude/skills/` copies.
Put workflow adaptations in the shared policy or app-specific instructions.

Template sync opens downstream PRs. Preserve Stonks and Eunomia's app-owned
instructions, skills, and tool-generated blocks. Do not run a sync
against an active downstream checkout to preview changes; use a disposable copy.

## App architecture

This template uses Clerk and Convex with direct reactive browser subscriptions.
Derive identity with the helpers in `convex/lib/auth.ts`, which every app shares;
decide what a caller may do with capabilities. The Next.js proxy only
guards routes. See `SETUP.md` for authentication and deployment setup.

Greptile and Claude both review PRs for comparison. Greptile settings live in
`.greptile/config.json`; automatic review-and-fix loops remain disabled.
Evidence uploads have no default destination; choose one appropriate to the task
before publishing artifacts.

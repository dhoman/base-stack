# Shared agent instructions and skills

Base Stack distributes shared agent policy through its existing template-sync
PRs. Each application owns the text outside the managed sections of `AGENTS.md`
and `CLAUDE.md`, including its commands, architecture, exceptions, and generated
Convex or Trigger.dev instructions.

## What to edit

| Content | Source | How it reaches an app |
| --- | --- | --- |
| Common engineering workflow and skill routing | `.agent-policy/common.md` in Base Stack | Managed `common` block in both instruction files |
| Next.js, Clerk, Convex, and UI conventions | `.agent-policy/base-stack.md` in Base Stack | Managed `base-stack` block for the full profile |
| App commands, domain rules, and exceptions | App's `AGENTS.md`, outside managed markers | App-owned; never replaced by sync |
| Agent-specific app instructions | App's `CLAUDE.md`, outside managed markers | App-owned; never replaced by sync |
| Subsystem guidance | App's nested `AGENTS.md` files | App-owned; reference from the root when needed |
| Seven imported workflow skills | Base Stack's `.agents/skills/<name>/` | Exact copies to both `.agents/skills/` and `.claude/skills/` |
| Greptile review settings | Base Stack's `.greptile/config.json` | Shared file updated through the `greptile-config` rule |
| App-specific Greptile rules and context | App's other `.greptile/` files | App-owned; never replaced by sync |
| Personal preferences and skills | Your global agent configuration | Never read or written by these scripts |

Essential instructions are rendered into the root files, so agents do not need
an include mechanism to find them. In Codex, an `AGENTS.override.md` at the same
level replaces `AGENTS.md`; it is not an app-specific appendix. Use ordinary
app-owned sections for exceptions.

Base Stack's `CLAUDE.md` also points to `AGENTS.md` for its local instructions.
Downstream Claude files retain their existing content, including any differences
from the app's `AGENTS.md`.

## Normal editing in Base Stack

Edit `common.md` or `base-stack.md`, then run:

```sh
npm run agents:sync
npm run agents:check
npm run test:run -- .template-sync/__tests__
```

Commit the source, generated instruction blocks, Claude skill copies, and
`.agent-policy/state.json` together. `agents:check` writes nothing and exits
nonzero for drift or a conflict. CI runs that check and the sync tests. The
distribution workflow also checks Base Stack's bundle before syncing an app.

Changes merged to Base Stack `main` trigger downstream PRs. The workflow never
merges those PRs. App-only instruction changes stay in the app. General
improvements should be proposed in Base Stack, including through the existing
`/upstream` relay where configured.

## Profiles and onboarding

Set `profile` on the repository entry in
`.template-sync/downstream-repos.json` in Base Stack:

- `base-stack` receives common policy, stack policy, the seven workflow skills,
  and the existing application template rules. This is the default for old entries.
- `agents-only` receives common policy, the seven workflow skills, and Greptile
  review settings. It receives no app code, Dockerfiles, Convex configuration,
  UI components, or npm scripts.

The registry includes a disabled example for each profile. Add a repository,
set its base branch, enable it, and make sure `TEMPLATE_SYNC_PAT` has access.
For an existing repo's first migration, set `agentPolicy.initialize` to `true`.
Stonks and Eunomia are configured for that initial migration.

The migration prepends shared sections to each root instruction file. It preserves
every byte of the existing app text, even where older style rules overlap the
shared defaults. Review that overlap in the migration PR; simplify app-owned text
separately when useful. It does not replace auth helpers or remove tool-managed
blocks. Missing instruction files are created.

After the first PR merges, remove `agentPolicy.initialize` or set it to `false`
in the registry. Once state exists, the initialization flag does not bypass any
edit checks. Missing state with existing managed markers always fails.

A new repository created from the Base Stack template already contains managed
state. Customize the text outside the markers and register it for future updates.
For non-Base-Stack projects, start from their own files and use `agents-only`.

`excludeRules: ["agent-policy"]` opts a repo out of future agent-bundle updates.
The legacy Claude skill rule explicitly lists only Convex files, so it cannot
silently reintroduce the seven workflow skills after this opt-out. Existing
downstream overrides for unrelated rules continue to work.

## Optional features

Some sync rules carry code only certain apps use, such as Stripe billing. Mark
those rules with `"features"` in `.template-sync/sync-manifest.json`, and opt a
repository in by listing features on its entry in `downstream-repos.json`:

```json
{ "repo": "eunomia", "profile": "base-stack", "features": ["billing-stripe", "webmcp"] }
```

A rule applies to a repository when its profile matches and either the rule
names no features or the repository has at least one of them. A repository
without `features` has none. Every feature name must appear in the manifest's
top-level `features` list. The sync fails before writing anything if a rule or
repository names an unknown feature. To add a feature, add its name to that list
first.

## Greptile reviews

Both profiles receive `.greptile/config.json`. The `greptile-config` rule uses
directory `merge` with only `config.json` included. Sync replaces that file as a
whole, including any downstream edits. It preserves app-owned `rules.md`,
`files.json`, and every other file in `.greptile/`. Add `greptile-config` to a
repository's `excludeRules` before maintaining its config independently.

The shared config enables reviews for PR opening events, skips drafts, requests
logic and syntax comments, and publishes a status check. It does not request
automatic reviews on pushes. Greptile also treats reopening a PR and marking it
ready for review as opening events. The status check is not made a required merge
check by this config.

Install and enable the Greptile GitHub App for each participating repository.
No application secret, dependency, or GitHub Actions workflow is needed. These
settings override dashboard values; see Greptile's
[configuration reference](https://www.greptile.com/docs/code-review/greptile-config-reference).
Claude's existing review workflow stays enabled for comparison.

The `greploop` and `greploop-apps` skills remain vendored unchanged and disabled
by shared policy unless the user explicitly requests a loop. Enabling ordinary
Greptile reviews does not enable repeated review requests or automated fix loops.

Changes merged to Base Stack `main` open downstream sync PRs, including for
Stonks and Eunomia. Merge those PRs to adopt the settings in each app.

## Preview without changing a downstream checkout

From a Base Stack checkout, this command reports the pending bundle changes
without writing them. Exit code 1 means changes are needed or a conflict was found;
read the output to distinguish them.

```sh
node .template-sync/scripts/sync-agent-policy.mjs \
  --source . --destination /path/to/stonks --profile base-stack --migrate --check
```

For a full diff, make a disposable copy of the downstream repo and pass that
directory as the destination. The regular `sync-to-repo.mjs` plans every sync rule
before writing, but it still writes its destination; never point it at an active
app checkout just to preview changes. The GitHub
workflow's `dry_run` option writes only its disposable runner checkout and does
not push or create a PR.

## Conflict handling

`.agent-policy/state.json` records the previous managed block contents and file
hashes/modes. The sync helper validates the entire agent bundle before writing:

- An edit or deletion inside a managed block is a conflict. Malformed, duplicated,
  nested, and untracked markers are also rejected.
- An edited or deleted managed skill file is a conflict. New local files inside
  a managed skill directory are not silently deleted.
- An existing different skill with the same name blocks first-time adoption.
  Byte-identical files can be adopted.
- Upstream file removals remove only previously owned, unmodified files. App-only
  skill directories remain untouched.
- Symlinks in managed paths are rejected, including symlinks to global skills.

To resolve an unintended local edit, restore the managed content from its last
accepted version. For an intentional exception, move the instruction into the
app-owned section or give an app-specific skill its own name before retrying.
Propose shared improvements upstream. Do not delete the state file or change its
hashes to force an update.

The state file is sync bookkeeping, not the source of the instructions. The sync
preflights conflicts but is not a filesystem transaction against concurrent edits;
run it in an isolated checkout. Profile changes remove only the managed policy
that no longer applies. Changing to `agents-only` does not uninstall application
code previously received through the full template profile.

## Updating the upstream skills

The seven skills are `before-and-after`, `code-structure`,
`evidence-driven-testing`, `greploop`, `greploop-apps`, `new-feature`, and `unslop`.
Their contents, support files, licenses, and executable permissions are copied
unchanged from `michaelshimeles/skills`. The original upstream `AGENTS.md` is stored
unchanged as `.agent-policy/upstream/workflow.md` for reference. It is not loaded
as the repository's active instructions.

Review an upstream commit, then import its full SHA from Base Stack:

```sh
npm run agents:vendor -- --ref <reviewed-40-character-commit-sha>
npm run agents:sync
npm run agents:check
npm run test:run -- .template-sync/__tests__
```

The importer requires an authenticated `gh` CLI. It downloads the full selected
bundle before writing, refuses local edits to already vendored skills, and records
per-file SHA-256 hashes and modes in `.agent-policy/sources.lock.json`. Omit `--ref`
to reimport the pinned version. The sync helper checks those hashes offline.
Upstream changes reach apps only through reviewed Base Stack and downstream PRs.

Keep workflow adaptations in `common.md`, `base-stack.md`, or app-owned
instructions. Do not modify the vendored skill files. In particular, repository
policy determines when to use an existing task worktree, which checks and evidence
fit the task, and whether Greptile or artifact publishing is part of the request.

This bundle uses its own `sources.lock.json`; it does not invent entries for the
`npx skills` lockfile format. The existing `skills-lock.json` and existing Convex
skills remain under the legacy seed-only rules. Updates to app-owned Convex skills
remain an app decision. Do not update the seven managed skills with `npx skills`.

## Repository and global unslop

Keep your global unslop for unrelated repositories. No command here changes
`~/.agents/skills`, `~/.codex/skills`, or global configuration. Base Stack and its
subscribers select `.agents/skills/unslop/SKILL.md` by repository-relative path.
The upstream skill retains its original name and contents.

Codex can display both a global and a repository skill with the same name. They
do not merge, so a bare `unslop` mention can be ambiguous; select the repository
entry or reference its path when necessary. See the official
[skill discovery documentation](https://learn.chatgpt.com/docs/build-skills) and
[instruction discovery documentation](https://learn.chatgpt.com/docs/agent-configuration/agents-md).

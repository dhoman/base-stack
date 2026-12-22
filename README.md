# Base Stack

Two things live in this repo:

1. **An opinionated app template** — Next.js App Router, Clerk auth, Convex as
   the reactive backend/data layer, Tailwind + shadcn/ui, Docker/Coolify
   deployment, a capabilities/billing layer, and agent-tool scaffolding.
2. **A sync factory** — a manifest-driven engine that keeps every downstream
   app built from this template in sync, automatically, via GitHub Actions
   and real pull requests. This is the part worth stealing even if you never
   touch Next.js, Clerk, or Convex.

If you just want a working app, skip to [Quick start](#quick-start). If you
want to run your *own* fleet of apps off a shared template the way this repo
does, read [The sync factory](#the-sync-factory) and
[Stealing these concepts for your own stack](#stealing-these-concepts-for-your-own-stack).

> **📖 Full setup — [SETUP.md](./SETUP.md)** is the canonical guide covering
> every Clerk + Convex step for both development and Coolify production.

## Quick start

```bash
npm install
```

Set `.env.local` (see [.env.example](./.env.example)):

```bash
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
CONVEX_DEPLOYMENT=dev:your-deployment
NEXT_PUBLIC_CONVEX_URL=https://your-deployment.convex.cloud
```

Complete the one-time Clerk ⇆ Convex auth wiring (JWT template + issuer
domain, optionally the user-sync webhook) — see [GETTING_STARTED.md](./GETTING_STARTED.md) —
then run everything:

```bash
npm run dev:all
```

The browser subscribes to Convex directly (`useQuery`/`useMutation`); data
pushes live to every connected client, no REST layer, no manual refetching.

## The sync factory

Base Stack is the *source of truth* for a fleet of downstream apps. When you
fix a bug in the shared Convex auth helpers, update a UI component, or change
a shared agent instruction, you push once to `main` here — and every
downstream app that opted in receives a real pull request with exactly that
change, ready to review and merge. Nobody copy-pastes template files by hand,
and nobody silently drifts from the template either.

```
push to main (base-stack)
        │
        ▼
.github/workflows/template-sync.yml
        │
        ├── reads .template-sync/downstream-repos.json  (who gets synced, which profile/features)
        ├── reads .template-sync/sync-manifest.json      (what gets synced, and how)
        │
        ▼
 GitHub Actions matrix job — one per downstream repo (max 3 in parallel)
        │
        ├── checkout downstream repo
        ├── sync-to-repo.mjs computes a full Sync Plan (dry, no writes) for every rule
        ├── if the plan is clean, write every file change
        ├── commit on a `template-sync/<sync-id>` branch
        └── open a PR against the downstream repo's base branch
```

### The two registries

- **`.template-sync/sync-manifest.json`** — the rulebook. Every rule names a
  source path in Base Stack, a destination path in the downstream repo, and a
  **Strategy** for reconciling the two. Strategies in use today:
  - `replace` — template always wins (shared library code, auth helpers).
  - `merge` — directory merge, keeps app-only files alongside synced ones.
  - `merge-add-only` — adds new entries, never overwrites app edits (seed
    config like `capabilities.config.ts`).
  - `merge-json-keys` — merges only specific top-level keys of a JSON file.
  - `merge-scripts-package-json` / `merge-env` — key-level merges for
    `package.json` scripts and `.env.example`.
  - `skip-if-modified` — sync once, then back off forever once the app has
    customized the file.
  - `rename-if-present` — for files being renamed across a migration.
  - `managed-agent-policy` — see [Agent policy](#agent-policy-and-skills) below.

  A rule can also carry `featureBlocks: true`: inside the shared file, lines
  between `// feature:<name>:start` and `// feature:<name>:end` only land in
  repos that opted into that feature (for example, the Stripe webhook route
  in `convex/http.ts` ships only to billing apps).

- **`.template-sync/downstream-repos.json`** — the roster. Each entry names
  an owner/repo, a base branch, a **Sync Profile** (`base-stack` for full
  apps, `agents-only` for repos that take *only* shared agent policy and no
  application code), an optional **Features** list (`billing-stripe`,
  `webmcp`, …), `excludeRules` to opt a repo out of specific rules forever,
  and `syncRuleOverrides` to change a rule's strategy for just that repo.

### Why PRs, not pushes

`sync-to-repo.mjs` always computes the **entire Sync Plan** before writing a
single byte — if any rule fails to plan, nothing is written, anywhere. The
workflow then opens a PR instead of pushing to the downstream's base branch
directly, so a human (or an agent) reviews the diff, can close it if a rule
should be excluded, and the normal downstream CI/review process still runs.
`workflow_dispatch` supports `dry_run` (preview only, no PR) and
`target_repo` (sync one repo on demand) for exactly this kind of safety net.

### Closing the loop: the upstream relay

Sync is one-directional by default (Base Stack → downstream), but fixes
usually start downstream. `.github/workflows/upstream-relay.yml` lets anyone
with push access comment `/upstream <what should change>` on any issue or PR
in a downstream repo. That opens an issue in Base Stack addressed to
`@claude`, Base Stack's own Claude workflow implements it and opens a PR
*there*, and once merged, the normal sync matrix propagates the fix back out
to every downstream app. One comment, one upstream fix, fleet-wide rollout.

## Stealing these concepts for your own stack

Base Stack is opinionated about Next.js, Clerk, and Convex — you may not want
any of that. The sync factory underneath doesn't care what your stack is.
These are the pieces worth lifting wholesale into your own "code factory,"
whatever frameworks you use:

1. **A declarative manifest, not a script per file.** One JSON file lists
   every synced path and the *strategy* that reconciles it, so adding a new
   synced file is a one-line config change, not a new script.
2. **A small, named set of merge strategies**, not one hardcoded behavior.
   `replace` / `merge` / `add-only` / `skip-if-modified` cover almost every
   real case of "template vs. app has diverged." Name them, document them,
   let overrides pick a different one per downstream repo.
3. **A registry of consumers with profiles and features**, separate from the
   manifest. The manifest says *what exists*; the registry says *who wants
   it*. This is what lets one template serve a "full app" profile and a
   "shared policy only" profile from the same source.
4. **Plan, then write.** Compute the full diff for every rule before
   touching disk. Partial syncs that die halfway through are how you corrupt
   a downstream repo's history.
5. **PRs as the distribution mechanism**, not direct commits. The CI matrix
   job is a *proposal* generator. Review stays human (or agent)-in-the-loop,
   and a repo can always reject one sync without opting out of all future
   ones.
6. **A reverse channel.** Without something like the upstream relay, every
   downstream fix either gets lost or has to be re-discovered and reapplied
   by hand in the template. A one-line `/upstream` comment convention is
   cheap to build and keeps the template itself alive instead of rotting
   while apps silently fork away from it.
7. **Treat your agent instructions as synced artifacts too**, not just code.
   See [Agent policy](#agent-policy-and-skills) — the same manifest/strategy
   machinery that syncs `lib/utils.ts` also syncs `AGENTS.md` managed blocks
   and pinned Claude/Codex skills, which is increasingly as important as
   syncing code.

None of this requires Next.js, Clerk, Convex, or even GitHub Actions
specifically — the same three artifacts (manifest, registry, matrix-job-that-opens-PRs)
work against any framework and any CI that can shell out to Node and `gh`.

## Agent policy and skills

Shared agent instructions live in `.agent-policy/common.md` (engineering
workflow, skill routing) and `.agent-policy/base-stack.md` (stack
conventions), plus seven pinned workflow skills vendored under
`.agents/skills/`. Edit the sources, then:

```bash
npm run agents:sync
npm run agents:check
```

This renders **managed blocks** into each app's `AGENTS.md` and `CLAUDE.md`.
Everything outside those markers is app-owned and is never touched by sync.
The `managed-agent-policy` strategy in the manifest is what makes this safe
to distribute the same way as code: it merges the managed block in, preserves
everything else byte-for-byte, and fails loudly on conflicts instead of
guessing. See [.agent-policy/README.md](./.agent-policy/README.md) for
profiles, onboarding an existing repo, and conflict handling.

## App concepts (capabilities, billing, agent tools)

`CONTEXT.md` defines the vocabulary for the app side of the template:
Capabilities (`domain.action` permission checks), Roles, Grants, Plans tied
to Stripe `lookup_key`s, and Agent Tools (`defineAgentTool`) exposed to
browser-side AI agents over WebMCP. See
[convex/CAPABILITIES.md](./convex/CAPABILITIES.md) for the implementation
pattern downstream apps copy.

## Production

Use [DEPLOYMENT.md](./DEPLOYMENT.md) for Docker/Coolify deployment steps.
Merging to `main` runs the production backend steps automatically through
the `Deploy Backend` GitHub Actions workflow: verify (lint, typecheck,
tests), deploy Convex, run migrations, and optionally deploy Trigger.dev
tasks. The Next.js app itself is built and deployed separately by Coolify.

## Where this is headed

Right now the sync factory and the Next/Clerk/Convex template are fused
together in one repo. The longer-term direction — inspired by how
[11ty's buildawesome](https://github.com/11ty/buildawesome) stayed a simple,
unopinionated core with pluggable template-language addons instead of
hard-coding one — is to split the factory (manifest format, strategies,
registry, matrix runner, upstream relay, agent-policy distribution) out from
any one stack's opinions, so other "stack packs" (a different frontend, a
different backend, no backend at all) can plug into the same factory without
forking it. That's not happening yet — see
[docs/vision-agentic-factory.md](./docs/vision-agentic-factory.md) for the
fuller plan — but it's the shape future changes here are aiming at.

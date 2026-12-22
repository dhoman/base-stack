# Vision: an "11ty" for agentic ecosystems / software factories

Status: **not started, not scheduled.** This is a planning doc to think
through what "make base-stack more flexible, 11ty-style" would actually mean
before touching anything. Nothing here should be implemented yet.

## Why 11ty is the right reference

[11ty's buildawesome](https://github.com/11ty/buildawesome) (née Eleventy)
stayed useful for a decade because it drew one line very deliberately: the
*core* only knows "take a directory of templates, run them through a
template-language plugin, write HTML." It never hard-coded Markdown, or
Nunjucks, or React. Template languages are addons. The core's job is the
plumbing (config, data cascade, file walking, output), not opinions about
what a template looks like.

Base-stack today does the opposite: the sync factory (manifest, registry,
matrix job, upstream relay, agent-policy distribution) is fused into one
repo with a specific, opinionated stack (Next.js + Clerk + Convex). That's
fine for its current job — serving dhoman's own apps — but it means the
factory can't serve anyone who wants a different frontend or backend
without them forking the whole repo and ripping the stack out by hand.

The 11ty move is: keep the factory's core boring and small, and make the
*stack* a plugin.

## What the "core" actually is, once separated

Looking at what's genuinely stack-agnostic in base-stack today:

- **Sync manifest format** (`sync-manifest.json`) — source/destination/strategy
  rules, `features`, `featureBlocks`, `profiles`. Zero Next.js/Clerk/Convex
  content in the *format* itself, only in the current file list.
- **Strategy implementations** — `replace`, `merge`, `merge-add-only`,
  `merge-json-keys`, `merge-scripts-package-json`, `merge-env`,
  `skip-if-modified`, `rename-if-present`, `managed-agent-policy`. These are
  generic string/file/JSON reconciliation functions. None of them know what
  a Convex function is.
- **Downstream registry format** (`downstream-repos.json`) — owner/repo,
  profile, features, excludeRules, overrides. Generic.
- **The matrix runner + PR workflow** (`template-sync.yml`) — checkout two
  repos, run the sync script, diff, commit, push, open PR. Only couples to
  GitHub Actions + `gh`, not to any app framework.
- **The upstream relay** (`upstream-relay.yml` + the companion Claude
  workflow) — comment-triggered issue creation in the source repo. Generic.
- **Agent policy distribution** (`sync-agent-policy.mjs`, managed blocks in
  `AGENTS.md`/`CLAUDE.md`, pinned skill vendoring). Generic — "an agent
  instruction file with owned vs. managed regions" has nothing to do with
  Next.js.

What's genuinely stack-specific: the actual *rule entries* (which files,
which strategy per file) and obviously the app code itself
(`app/`, `components/`, `convex/`).

So the core/addon split is almost free — it's mostly a matter of where files
live, not a rewrite of the mechanism.

## Target shape

```
software-factory/                  (the 11ty-equivalent: generic engine)
  packages/
    sync-core/                     strategies, plan computation, manifest schema
    sync-github/                   matrix workflow generator + PR bot, gh-specific
    agent-policy-core/             managed-block merge, skill vendoring, state.json
    upstream-relay/                comment -> issue relay, CI-agnostic where possible
  cli/                             `factory init`, `factory plan`, `factory sync`

stack-packs/                       (11ty's "template language addons", equivalent)
  base-stack-next-clerk-convex/    today's base-stack content, as a pack
  <other-stack-pack>/              anyone else's opinionated stack + its own manifest

your-template-repo/
  factory.config.(js|json)         picks a stack pack (or none), wires sync-core
  .template-sync/                  manifest + registry, same format as today
```

A repo built this way can:
- use a published stack pack (clone-and-go, like base-stack today), or
- have no stack pack at all and just use `sync-core` + the registry/manifest
  format to run its *own* completely custom sync factory with its own files,
  or
- mix: use `sync-core`'s strategies and matrix runner, but author every rule
  itself.

This is exactly the "steal the concepts" section of the README, just made
literal and installable instead of requiring someone to copy code by hand.

## Why this matters beyond one person's templates

The interesting long-term framing isn't "a nicer template repo." It's:
**agentic coding setups are themselves becoming multi-repo fleets** — shared
`AGENTS.md`/`CLAUDE.md` policy, shared skills, shared tool configs, shared
CI conventions, propagated across many repos that an agent (or a team of
agents) maintains. That's a software-factory problem independent of frontend
or backend choice. Today everyone solves it ad hoc (copy-paste, custom
scripts, nothing at all, bit-rot). A generic, 11ty-shaped core — strategies +
manifest + registry + matrix PR runner + reverse relay — is a real candidate
for becoming the boring, reusable layer underneath a lot of different
people's agent setups, the same way 11ty became the boring, reusable layer
underneath a lot of different people's static sites.

Concretely, a mature version of this should be able to answer "how do I keep
50 agent-maintained repos' tool configs, skills, and shared libraries in
sync, with a safe review loop and a way for any of them to propose a fix
upstream" — for *any* stack, not just this one.

## Phased plan (not scheduled)

1. **Extract, don't redesign.** Move `sync-core` strategy functions and the
   manifest/registry JSON schemas into a standalone package with tests,
   byte-for-byte compatible with today's `sync-manifest.json` /
   `downstream-repos.json`. No behavior changes. Base-stack depends on the
   package instead of vendoring the scripts.
2. **Extract the GitHub-specific runner** (`sync-github`) the same way:
   matrix generation, PR body templating, dry-run mode. Keep the workflow
   YAML as a thin caller.
3. **Extract agent-policy distribution** (`agent-policy-core`) similarly;
   it's already the most self-contained piece (own README, own state file).
4. **Publish base-stack's current Next/Clerk/Convex content as the first
   stack pack**, proving the split works end to end against the real
   downstream repos (stonks, eunomia, sindri-select) with zero sync
   behavior change for them.
5. **Only then** consider a second stack pack or a bare `sync-core`-only
   template, to prove the core is genuinely stack-agnostic and not just
   theoretically so.
6. **Write the public-facing docs/CLI** once there are two real consumers
   (base-stack's own pack + at least one other), not before — 11ty's own
   plugin API hardened from real plugins, not speculative design.

Each phase should ship with the existing downstream repos still syncing
correctly; this is infrastructure a person's actual apps depend on, so the
migration path matters more than the destination.

## Explicit non-goals for now

- Not building a hosted service or dashboard.
- Not generalizing past GitHub Actions + `gh` until there's a real second
  CI target asking for it.
- Not designing a plugin marketplace. One other real stack pack is the bar
  for "this abstraction is real," not a registry of them.
- Not doing any of this before the README/video above ship and get real
  feedback on whether the current, fused version is even clear to outsiders.

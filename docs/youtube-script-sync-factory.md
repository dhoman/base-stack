# YouTube script — "I turned my app template into a code factory (steal this)"

Working title options:
- "I turned my Next.js template into a PR-generating code factory"
- "Sync Matrix: how I keep 3 apps in sync with one repo (and zero copy-paste)"
- "Template sync + auto-PRs: the base-stack pattern (steal it for any stack)"

Target length: ~10–13 min. Audience: solo/small-team devs maintaining more
than one app off a shared starting point, plus anyone curious about
agentic/CI automation patterns, regardless of stack.

Suggested description/tags block is at the bottom.

---

## 0. Cold open (0:00–0:30)

**[SCREEN: GitHub notification — "chore: sync from base-stack template" PR,
auto-opened, auto-labeled, with a file diff list]**

> This pull request opened itself. Nobody wrote it. I changed one file in one
> repo, pushed to main, and three other apps each got their own PR with
> exactly the change they needed — no more, no less. This video is about how
> that works, and — more importantly — how to build the same thing for
> *your* stack, even if it's nothing like mine.

**[TITLE CARD]**

## 1. The problem (0:30–1:30)

**[SCREEN: terminal / file tree, three separate app repos side by side]**

> I maintain a few apps that all start from the same template — same auth
> setup, same backend helpers, same UI components, same agent instructions
> for Claude and Codex. Classic "template repo" story. The problem with
> template repos is day two: you fix a bug in the auth helper in app #2, and
> now app #1 and app #3 are quietly wrong, and nobody will notice until
> something breaks in production.
>
> The usual fixes are either "copy-paste the file around by hand and hope"
> or "never touch the shared code again." Neither is good enough. So I built
> a sync factory into the template itself: base-stack.

## 2. What base-stack actually is (1:30–2:30)

**[SCREEN: repo root listing]**

> Base-stack is two things stapled together. One: it's an opinionated app
> template — Next.js, Clerk for auth, Convex as a reactive backend, Tailwind,
> shadcn, Docker/Coolify deploy. If you want exactly that stack, clone it and
> go, it's in SETUP.md.
>
> Two — and this is the part I actually want to talk about — it's a sync
> engine. Base-stack is the *source*. Downstream apps are the *consumers*.
> When I push to base-stack's main branch, a GitHub Actions matrix job wakes
> up, diffs the template against every downstream app that opted in, and
> opens a real pull request in each one.

## 3. The two files that run everything (2:30–5:00)

**[SCREEN: .template-sync/sync-manifest.json, scrolled slowly]**

> Everything is driven by two JSON files. The first is the manifest — it's
> the rulebook. Every entry says: here's a source path in base-stack, here's
> where it lands downstream, and here's the *strategy* for reconciling them.

**[Highlight a few rule entries: `replace`, `merge-add-only`, `skip-if-modified`]**

> Strategies matter more than they sound. `replace` means the template
> always wins — that's for stuff like shared Convex auth helpers, nobody
> should be forking those. `merge-add-only` is for seed config — it adds new
> entries but never overwrites what the app already customized, so my
> capabilities config doesn't get stomped every sync. `skip-if-modified`
> syncs a scaffold file once, and the moment the app edits it, backs off
> forever. There's also a feature-block trick — inside one shared file I can
> wrap lines in `// feature:billing-stripe:start` / `:end` markers, so only
> apps that opted into Stripe billing get that block.

**[SCREEN: .template-sync/downstream-repos.json]**

> The second file is the registry — who actually gets synced. Each app gets
> a profile — "full app" gets everything, "agents-only" gets *just* the
> shared agent instructions and nothing else, useful for repos that don't
> even use this stack but still want my Claude/Codex conventions. Each app
> can also list features it opted into, and can exclude specific rules or
> override a rule's strategy just for itself.

## 4. Watching it run (5:00–7:00)

**[SCREEN: GitHub Actions run — matrix job, one row per downstream repo]**

> Here's an actual run. The matrix job fans out, one job per downstream
> repo, three at a time. Each job checks out base-stack *and* the downstream
> repo, runs the sync script, which — important part — plans the *entire*
> diff across every rule before writing a single file. If any rule can't be
> planned cleanly, nothing gets written, anywhere. No partial syncs, ever.

**[SCREEN: resulting PR in a downstream repo — title, body with sync ID, file list, review instructions]**

> If there are changes, it commits on a `template-sync/<id>` branch, pushes,
> and opens a PR with the file list and a sync ID baked into the title. I
> can review it like any other PR, see exactly what moved, and merge or
> close it. If I never want a given file synced again, I add its rule ID to
> that repo's exclude list and it's permanently out.
>
> There's also a dry-run mode — `workflow_dispatch` with `dry_run: true` —
> that computes everything and reports it in the Actions summary without
> ever touching a real branch. I use that before any manifest change I'm
> not 100% sure about.

## 5. The part people miss: it goes both ways (7:00–8:30)

**[SCREEN: a GitHub comment "/upstream fix the webhook signature check" on a downstream PR]**

> Sync is one-directional by default, but fixes start downstream constantly
> — someone's in app #2's code and finds a real bug in the shared auth
> helper. So there's an upstream relay: comment `/upstream` plus what should
> change, on any issue or PR in a downstream repo, and a workflow opens an
> issue in base-stack addressed to Claude. Claude implements it there, opens
> a PR in base-stack, and once that merges, the normal sync matrix ships the
> fix back out to *every* downstream app automatically. One comment becomes
> a fleet-wide fix.

## 6. Agent instructions are synced too (8:30–9:30)

**[SCREEN: AGENTS.md with managed-block markers highlighted]**

> One thing I didn't expect to matter this much: agent instructions for
> Claude and Codex are synced the exact same way as code. `AGENTS.md` and
> `CLAUDE.md` have a managed block that base-stack owns, and everything
> outside it is app-owned and never touched. Same manifest, same strategy
> concept, just a strategy called `managed-agent-policy` that merges the
> block in and fails loudly on a real conflict instead of guessing. If
> you're running agents across more than one repo, this is the same drift
> problem as code, and it deserves the same fix.

## 7. Steal this, even if you hate my stack (9:30–11:30)

**[SCREEN: whiteboard-style diagram — manifest, registry, matrix job, PR]**

> You might not want Next.js, Clerk, or Convex. Fine — none of this depends
> on any of those. What you should actually take is:
>
> 1. A declarative manifest — source, destination, strategy — not a pile of
>    one-off scripts.
> 2. A small named set of merge strategies: replace, merge, add-only,
>    skip-if-modified. That covers almost every real "template vs. app
>    diverged" situation.
> 3. A registry of consumers, separate from the manifest — who wants what,
>    with profiles and opt-in features.
> 4. Plan the whole diff before writing anything.
> 5. Ship changes as pull requests, never direct pushes. Keep a human or an
>    agent in the review loop.
> 6. Build a reverse channel on day one, or your template rots while every
>    app quietly forks away from it.
>
> That's it. That's a code factory. It's maybe 500 lines of Node and a
> GitHub Actions workflow. You can build this in an afternoon for whatever
> stack you actually use.

## 8. Where I'm taking this next (11:30–12:30)

**[SCREEN: 11ty / buildawesome GitHub page]**

> Right now the factory and my opinionated stack are the same repo, which
> means the factory only knows how to serve Next/Clerk/Convex apps. I'm
> looking at 11ty's buildawesome project as the model for where this goes —
> it stayed a small, boring core and let template languages plug in instead
> of hard-coding one. I want the same split here: pull the manifest format,
> the strategies, the registry, the matrix runner, and the upstream relay
> out into something stack-agnostic, so a completely different "stack pack"
> — different frontend, different backend, maybe no backend — can plug into
> the same factory without forking it. Not doing that yet. Link to the full
> writeup is in the description if you want to follow along or tell me I'm
> wrong about the design.

## 9. Outro / CTA (12:30–13:00)

**[SCREEN: repo README, scrolled to "Stealing these concepts"]**

> Repo's linked below, README has the whole breakdown including the part
> written specifically for people not using my stack. Clone it, rip the
> `.template-sync` folder out, point it at your own repos. If you build your
> own version of this for a different stack, I want to see it — drop it in
> the comments.

---

## Suggested description

```
I built a "sync factory" into my app template: push to the template's main
branch, and a GitHub Actions matrix job opens a real pull request in every
downstream app that opted in — with exactly the files it needs, merged with
whatever strategy fits (replace / merge / add-only / skip-if-modified), plus
a reverse "/upstream" relay so fixes that start downstream flow back up.

This video walks through how it works end to end, and — more importantly —
the five or six concepts worth stealing even if you don't use my stack
(Next.js + Clerk + Convex, opinionated on purpose).

00:00 The problem with template repos
01:30 What base-stack actually is
02:30 The manifest + the registry
05:00 Watching a sync run end to end
07:00 The upstream relay (fixes flow both ways)
08:30 Syncing agent instructions, not just code
09:30 Steal this for your own stack
11:30 Where this goes next (an 11ty-style factory)
12:30 Wrap up

Repo: <link>
Vision doc: <link to docs/vision-agentic-factory.md>
```

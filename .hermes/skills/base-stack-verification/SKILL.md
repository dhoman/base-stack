---
name: base-stack-verification
description: Verify changes in this Next.js/Clerk/Convex base stack
version: 1.0.0
metadata:
  hermes:
    tags: [development, verification, nextjs, convex, clerk]
    category: development
    requires_toolsets: [terminal]
---

# Base Stack Verification

## When to Use

Use this skill whenever changing this repository. Follow the loop:
inspect -> plan -> change -> run -> verify -> fix -> repeat -> summarize.

Scale verification to the change. Prefer the smallest targeted check first, then run broader checks before summarizing user-visible or deploy-affecting work.

## Repo Facts

- Stack: Next.js App Router, React 19, TypeScript strict mode, Tailwind, shadcn/ui, Clerk auth, Convex backend/data layer, Vitest/jsdom tests, Docker/Coolify-friendly production image.
- Package manager: npm. `package-lock.json` is present, so use `npm ci` for clean installs and CI-like verification.
- App code lives in `app/`, UI in `components/`, shared/server utilities in `lib/`, Convex functions/schema in `convex/`.
- Clerk is real: `@clerk/nextjs` is installed, `app/layout.tsx` wraps with `ClerkProvider` (and `ConvexClientProvider`) when `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` is set, `middleware.ts` protects route groups, and server components use `auth()`.
- Convex is reactive: the browser subscribes directly via `useQuery`/`useMutation` (`components/convex-client-provider.tsx` → `ConvexProviderWithClerk`). `convex/schema.ts` defines `profiles`, `demo_todo_lists`, `demo_todo_items`, `app_migrations`; `convex/todos.ts` handlers derive the user from `ctx.auth.getUserIdentity()` (no `userId` args); `convex/auth.config.ts` trusts the Clerk `convex` JWT template via `CLERK_JWT_ISSUER_DOMAIN`. There is no REST/API-route data layer.
- Tests are configured by `vitest.config.ts`, `tests/setup.ts`, and Clerk mocks (`tests/mocks/clerk.ts`). Component tests mock `convex/react`. Test files live under `**/__tests__/**/*.{test,spec}.{ts,tsx}`.
- Deployment files are present: `Dockerfile`, `docker-compose.prod.yml`, `docker-build.sh`, `DEPLOYMENT.md`, and the canonical `SETUP.md`. Convex functions deploy via `.github/workflows/deploy.yml` (`npx convex deploy`); the app deploys via Coolify. The production Dockerfile validates build args for `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CONVEX_URL`, and `SKIP_ENV_VALIDATION`.
- The Supabase→Convex migration is complete: the Supabase clients, migrations, tutorial UI, `Dockerfile.migrate`, and Supabase workflow have been removed. Only historical planning docs under `.taskmaster/` still mention Supabase.

## Quick Reference

- Install: `npm ci` for clean reproducible install; README setup says `npm install`.
- Dev server: `npm run dev`; safer wrapper with basic env warning: `npm run dev:safe`.
- Convex cloud dev/codegen: `npm run setup:convex`.
- Convex local dev/codegen: `npm run convex:local`.
- Current Convex env selection: `npm run convex:deployment:current`.
- Convex migration status: `npm run convex:migrations:list`.
- Run Convex migrations: `npm run convex:migrate`.
- Lint: `npm run lint`.
- Tests: `npm run test:run`; watch mode is `npm test`; coverage is `npm run test:coverage`.
- Typecheck: no package script exists. Use `npx tsc --noEmit` when TypeScript risk warrants it, and recommend adding `"typecheck": "tsc --noEmit"`.
- Build: `npm run build`.
- Deployment precheck: `npm run pre-deploy` runs lint then build.
- Docker local build helper: `./docker-build.sh`.
- Docker production build helper: `./docker-build.sh production`.
- Compose production smoke path from docs: `docker-compose -f docker-compose.prod.yml up --build -d`.

## Verification Procedures

### TypeScript or Logic Changes

1. Inspect touched code and nearby tests.
2. Run targeted tests when possible, e.g. `npm run test:run -- lib/__tests__/utils.test.ts`.
3. Run `npm run test:run` for shared logic, API contracts, or changed test setup.
4. Run `npx tsc --noEmit` for type-heavy changes because there is no `typecheck` script.
5. Run `npm run lint` if imports, React code, API handlers, or formatting-sensitive code changed.

### Next.js and Frontend Changes

1. Run relevant component tests, then `npm run test:run` for broad UI behavior changes.
2. Run `npm run lint` and `npm run build` before summarizing user-visible page/layout changes.
3. Start `npm run dev` or `npm run dev:safe` when runtime behavior matters.
4. Verify in a browser manually or with the available local browser tool. Do not assume a specific browser automation tool. Confirm the changed route renders, no obvious console/runtime errors appear, and the core interaction works at desktop and a narrow/mobile viewport when layout changed.

### Clerk/Auth Changes

1. Check `middleware.ts`, `app/layout.tsx`, auth pages under `app/auth/`, protected pages, and API routes using `auth()`.
2. Run Clerk-related tests or API route tests, especially unauthenticated and authenticated paths.
3. Verify missing-env behavior: without `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, layout renders without `ClerkProvider`; with Clerk env configured, sign-in/sign-up routes should render Clerk components.
4. For API route auth changes, confirm 401 behavior when `auth()` has no `userId` and owner-scoped behavior when `userId` is present.

### Convex Schema, Query, Mutation, or Action Changes

1. Inspect `convex/schema.ts`, `convex/todos.ts`, `convex/migrations.ts`, and any API/server code using `createTodoService`.
2. Run `npm run setup:convex` for cloud dev codegen/push, or `npm run convex:local` for local deployment codegen/push. Keep it running only as long as needed.
3. Run `npx tsc --noEmit` after generated types or function signatures change.
4. Run `npm run test:run` for API/client service behavior.
5. For migration changes, run `npm run convex:migrations:list`, then `npm run convex:migrate` only after confirming the target deployment with `npm run convex:deployment:current`.
6. Never run `npm run convex:migrate:prod` unless explicitly requested and the target production deployment has been confirmed.

### Docker, Coolify, or Deployment Changes

1. Read `DEPLOYMENT.md`, `Dockerfile`, `docker-compose.prod.yml`, and `docker-build.sh` before editing.
2. Run `npm run pre-deploy` for app-level deploy readiness.
3. For Dockerfile/build arg changes, run `./docker-build.sh` if local Docker verification is needed and env files are available.
4. For production settings, verify the app's few required vars: build-time `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CONVEX_URL`, `SKIP_ENV_VALIDATION`; runtime `CLERK_SECRET_KEY`. On Coolify these are set in the UI (Build Variables + Environment Variables), not a committed `.env.production`. Convex-side vars (`CLERK_JWT_ISSUER_DOMAIN`, `CLERK_WEBHOOK_SECRET`) live on the Convex deployment. See `SETUP.md`.
5. `.github/workflows/deploy.yml` deploys Convex functions (`npx convex deploy`) using the `CONVEX_DEPLOY_KEY` secret; the app itself deploys via Coolify.

## Failure Loop

- If a command fails, capture the exact command, exit/failure summary, and likely cause.
- Fix the smallest plausible cause.
- Re-run the failing command first.
- After it passes, run the broader check that originally justified it.
- If blocked by missing secrets, missing Convex login/deployment, network access, or unavailable Docker, say so plainly and list the closest checks that did run.

## Guardrail Review

Existing useful guardrails:

- Strict TypeScript in `tsconfig.json`.
- Next ESLint config in `eslint.config.mjs`.
- Vitest with jsdom, React Testing Library, jest-dom, and Clerk mocks (component tests mock `convex/react`).
- Tests for the todo app (mocked Convex hooks) and utility env checks.
- `npm run pre-deploy` combines lint and build.
- Convex migration helpers track executed data migrations in `app_migrations`.
- Docker build validates required public Clerk and Convex build-time env vars.
- Claude PR review workflow is configured to run build, lint, and tests.

Missing lightweight guardrails worth adding later:

- Add `"typecheck": "tsc --noEmit"` and include it in `pre-deploy`.
- Add a CI workflow that runs `npm ci`, `npm run lint`, `npm run typecheck`, `npm run test:run`, and `npm run build` on pull requests.
- Add Convex-focused tests or a documented local smoke test for `convex/todos.ts` ownership and ordering behavior.
- Add a browser smoke test for protected route redirect/sign-in and the todo create/toggle/reorder flow.

## Pitfalls

- Do not invent scripts. There is no `npm run typecheck` yet.
- `npm run lint` maps to `next lint`; if Next reports that this command is unavailable, record that repo-script failure and recommend updating the lint script.
- Convex auth requires the Clerk `convex` JWT template and `CLERK_JWT_ISSUER_DOMAIN` set on the deployment; without them `ctx.auth.getUserIdentity()` is null and queries return unauthenticated. This is environment setup, not a code bug.
- Convex commands can require authentication, network access, and a selected deployment. Always identify the deployment before running migrations.
- `npm run setup:convex` and `npm run convex:local` are watchers; stop them after verifying codegen/push status.

## Final Summary Format

Use this shape in the final response:

```md
Files changed:
- ...

Commands run:
- `...` - passed/failed/skipped

Checks passed:
- ...

Checks failed:
- ...

Runtime/browser behavior verified:
- ...

Blockers:
- ...

Suggested guardrails:
- ...
```

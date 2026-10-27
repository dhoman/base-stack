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

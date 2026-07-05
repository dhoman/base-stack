# CLAUDE.md - Base Stack Coding Guidelines

## Build Commands
- `npm run dev` - Run Next.js dev server (Next.js only)
- `npm run dev:all` - Run Next.js + the Convex dev watcher together (preferred)
- `npm run build` - Build for production
- `npm run start` - Start production server
- `npm run lint` - Run ESLint checks
- `npm run test:run` - Run the Vitest suite once

## Code Style Guidelines
- **TypeScript**: Strict types enabled. Use explicit return types for functions.
- **File Structure**: Follow Next.js App Router conventions
- **Imports**: Group imports: 1) React/Next.js, 2) External libraries, 3) Components, 4) Utils
- **Component Naming**: PascalCase for components, camelCase for functions/variables
- **Error Handling**: Use try/catch blocks with appropriate error messages
- **CSS**: Use Tailwind utility classes with shadcn/ui components
- **Component Structure**: Prefer small, focused components with clear responsibilities
- **Formatting**: Implicit - uses ESLint/Next.js defaults
- **Auth**: Clerk for auth. The browser subscribes to Convex directly (reactive `useQuery`/`useMutation`) authenticated by a Clerk JWT (the `convex` JWT template). Convex functions derive the user via `ctx.auth.getUserIdentity()` — never accept a `userId` as a client argument. The Next.js server layer (middleware + `auth()`) only guards routes.
- **Convex**: Backend/data lives in `convex/`. Queries/mutations use `query`/`mutation` from `./_generated/server`. Schema + indexes in `convex/schema.ts`; data migrations in `convex/migrations.ts`. Auth trust is configured in `convex/auth.config.ts` via the `CLERK_JWT_ISSUER_DOMAIN` deployment env var. See [SETUP.md](./SETUP.md).
- **Path Aliases**: Use @ prefix for imports (@/components, @/lib, @/convex, etc.)
- **UI Components**: Use shadcn/ui components with New York style variant
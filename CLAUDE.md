# CLAUDE.md - Base Stack Coding Guidelines

## Build Commands
- `npm run dev` - Run development server with turbopack
- `npm run build` - Build for production
- `npm run start` - Start production server
- `npm run lint` - Run ESLint checks

## Code Style Guidelines
- **TypeScript**: Strict types enabled. Use explicit return types for functions.
- **File Structure**: Follow Next.js App Router conventions
- **Imports**: Group imports: 1) React/Next.js, 2) External libraries, 3) Components, 4) Utils
- **Component Naming**: PascalCase for components, camelCase for functions/variables
- **Error Handling**: Use try/catch blocks with appropriate error messages
- **CSS**: Use Tailwind utility classes with shadcn/ui components
- **Component Structure**: Prefer small, focused components with clear responsibilities
- **Formatting**: Implicit - uses ESLint/Next.js defaults
- **Auth**: Use Clerk auth with Supabase RLS via JWT passthrough
- **Supabase Migrations**: NEVER create functions in the `auth` schema - it's managed by Supabase and you don't have write permissions. Always use `public` schema for custom functions (e.g., `public.my_function()` not `auth.my_function()`)
- **Path Aliases**: Use @ prefix for imports (@/components, @/lib, etc.)
- **UI Components**: Use shadcn/ui components with New York style variant
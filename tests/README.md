# Testing Infrastructure

This directory contains the shared testing setup for the base-stack template.

## Required Dependencies

Add these devDependencies to your `package.json`:

```bash
npm install --save-dev vitest @vitest/coverage-v8 @vitest/ui \
  @testing-library/react @testing-library/dom @testing-library/jest-dom @testing-library/user-event \
  msw jsdom @vitejs/plugin-react
```

## Required Scripts

Add these scripts to your `package.json`:

```json
{
  "scripts": {
    "test": "vitest",
    "test:run": "vitest run",
    "test:ui": "vitest --ui",
    "test:coverage": "vitest run --coverage"
  }
}
```

## Directory Structure

```
tests/
├── setup.ts              # Global test setup (jest-dom, MSW, Next.js mocks)
├── mocks/
│   ├── clerk.ts          # Clerk authentication mocks (synced from base-stack)
│   ├── supabase.ts       # Supabase client mocks + data factories (customize for your schema)
│   ├── handlers.ts       # MSW API handlers (replace with your own API routes)
│   └── server.ts         # MSW server setup
└── README.md             # This file
```

## Customization Guide

### `mocks/supabase.ts`
The Supabase client mock is universal, but **you must customize the data factories** for your own database schema:

```typescript
// Replace these with your own types and factories
export function createMockUser(overrides = {}): User {
  return {
    id: "user-1",
    email: "test@example.com",
    // ... your schema fields
    ...overrides,
  };
}
```

### `mocks/handlers.ts`
This file contains MSW handlers for API routes. **Replace entirely** with handlers for your own API endpoints:

```typescript
import { http, HttpResponse } from "msw";

export const handlers = [
  http.get("/api/your-endpoint", () => {
    return HttpResponse.json({ data: "your response" });
  }),
  // ... your API handlers
];
```

### `mocks/server.ts`
Usually no changes needed unless you have special MSW configuration requirements.

## Writing Tests

### Co-located Tests
Place test files next to the code they test:

```
lib/
├── utils.ts
└── __tests__/
    └── utils.test.ts

components/
├── my-component.tsx
└── __tests__/
    └── my-component.test.tsx
```

### Using Mocks

```typescript
import { clerkMockState } from "../../tests/mocks/clerk";
import { mswDataStore } from "../../tests/mocks/handlers";

beforeEach(() => {
  // Reset mocks between tests
  clerkMockState.reset();
  mswDataStore.reset();
});

it("should handle signed out state", () => {
  clerkMockState.setSignedIn(false);
  // ... test code
});
```

## Synced from base-stack

Files marked with `replace` strategy are kept in sync with base-stack:
- `tests/mocks/clerk.ts` - Universal Clerk mocks

Files marked with `skip-if-modified` are provided as scaffolding:
- `vitest.config.ts` - Customize as needed
- `tests/setup.ts` - Add custom setup
- `tests/mocks/supabase.ts` - Customize factories
- `tests/mocks/handlers.ts` - Replace with your API handlers
- `tests/mocks/server.ts` - Usually no changes needed

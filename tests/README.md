# Testing Infrastructure

This directory contains the shared testing setup for the base-stack template.

## Required Dependencies

Add these devDependencies to your `package.json`:

```bash
npm install --save-dev vitest @vitest/coverage-v8 @vitest/ui \
  @testing-library/react @testing-library/dom @testing-library/jest-dom @testing-library/user-event \
  jsdom @vitejs/plugin-react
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
├── setup.ts              # Global test setup (jest-dom, Next.js + Clerk mocks)
├── mocks/
│   └── clerk.ts          # Clerk authentication mocks (synced from base-stack)
└── README.md             # This file
```

## Testing components that use Convex

The app talks to Convex through reactive hooks, so mock `convex/react` in the
test and drive query results / assert mutations. Route queries by function name
with `getFunctionName` so you don't depend on reference identity:

```typescript
import { vi, type Mock } from "vitest";
import { getFunctionName } from "convex/server";
import { useQuery, useMutation } from "convex/react";

vi.mock("convex/react", () => ({
  useQuery: vi.fn(),
  useMutation: vi.fn(),
}));

const mockUseQuery = useQuery as unknown as Mock;
const mockUseMutation = useMutation as unknown as Mock;

beforeEach(() => {
  mockUseMutation.mockReturnValue(vi.fn().mockResolvedValue({}));
  mockUseQuery.mockImplementation((ref, args) => {
    if (args === "skip") return undefined;
    const name = getFunctionName(ref);
    if (name === "todos:getTodoLists") return [/* ... */];
    return undefined;
  });
});
```

See `components/__tests__/todo-app.test.tsx` for a full example.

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

### Using the Clerk mock

```typescript
import { clerkMockState } from "../../tests/mocks/clerk";

beforeEach(() => {
  clerkMockState.reset();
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

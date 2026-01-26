import { vi } from "vitest";
import type { Profile, TodoList, TodoItem } from "@/lib/types";

// Data factories for creating test data
export function createMockProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: "profile-1",
    clerk_user_id: "user_test123",
    email: "test@example.com",
    name: "Test User",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

export function createMockTodoList(
  overrides: Partial<TodoList> = {}
): TodoList {
  return {
    id: `list-${Date.now()}`,
    title: "Test List",
    description: null,
    owner_id: "profile-1",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

export function createMockTodoItem(
  overrides: Partial<TodoItem> = {}
): TodoItem {
  return {
    id: `item-${Date.now()}`,
    title: "Test Item",
    description: null,
    completed: false,
    list_id: "list-1",
    sort_order: 0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    completed_at: null,
    ...overrides,
  };
}

// Mock query builder chain
interface MockQueryBuilder<T> {
  select: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  order: ReturnType<typeof vi.fn>;
  single: ReturnType<typeof vi.fn>;
  maybeSingle: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  data: T | T[] | null;
  error: Error | null;
}

export function createMockQueryBuilder<T>(
  data: T | T[] | null = null,
  error: Error | null = null
): MockQueryBuilder<T> {
  const builder: MockQueryBuilder<T> = {
    data,
    error,
    select: vi.fn().mockReturnThis(),
    insert: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    delete: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({ data, error }),
    maybeSingle: vi.fn().mockResolvedValue({ data, error }),
    limit: vi.fn().mockReturnThis(),
  };

  // Make chainable methods return the builder
  builder.select.mockReturnValue(builder);
  builder.insert.mockReturnValue(builder);
  builder.update.mockReturnValue(builder);
  builder.delete.mockReturnValue(builder);
  builder.eq.mockReturnValue(builder);
  builder.order.mockReturnValue(builder);
  builder.limit.mockReturnValue(builder);

  return builder;
}

// Mock Supabase client
export function createMockSupabaseClient() {
  return {
    from: vi.fn().mockReturnValue(createMockQueryBuilder()),
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }),
      getSession: vi
        .fn()
        .mockResolvedValue({ data: { session: null }, error: null }),
    },
  };
}

// Setup mock for Supabase
export function setupSupabaseMock(): void {
  const mockClient = createMockSupabaseClient();

  vi.mock("@/lib/supabase/client", () => ({
    createClient: () => mockClient,
  }));

  vi.mock("@/lib/supabase/client-with-token", () => ({
    createClientWithToken: () => mockClient,
  }));

  vi.mock("@/lib/supabase/server", () => ({
    createClient: () => Promise.resolve(mockClient),
  }));
}

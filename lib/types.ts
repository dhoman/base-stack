export interface Profile {
  id: string;
  clerk_user_id: string;
  email: string | null;
  name: string | null;
  created_at: string;
  updated_at: string;
}

export interface TodoList {
  id: string;
  title: string;
  description: string | null;
  owner_id: string;
  created_at: string;
  updated_at: string;
}

export interface TodoItem {
  id: string;
  title: string;
  description: string | null;
  completed: boolean;
  list_id: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface TodoListShare {
  id: string;
  list_id: string;
  shared_with_id: string;
  permission: 'read' | 'write' | 'admin';
  created_at: string;
}

// Types for joined queries  
export interface TodoItemWithList {
  list_id: string;
  demo_todo_lists: {
    owner_id: string;
  };
}
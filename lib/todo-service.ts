import type { TodoList, TodoItem, Profile } from "@/lib/types";

// Client-side service using API routes
export const todoService = {
  // Profile operations
  async ensureProfile(email: string, name?: string): Promise<Profile> {
    const response = await fetch('/api/todos/profile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, name }),
    });

    if (!response.ok) {
      const errorData = await response.text();
      console.error('Profile creation error:', response.status, errorData);
      throw new Error(`Failed to ensure profile: ${response.status} ${errorData}`);
    }

    return response.json();
  },

  async getProfile(): Promise<Profile | null> {
    const response = await fetch('/api/todos/profile');
    
    if (!response.ok) {
      if (response.status === 401) {
        throw new Error('Unauthorized');
      }
      throw new Error('Failed to get profile');
    }

    return response.json();
  },

  // Todo list operations
  async getTodoLists(): Promise<TodoList[]> {
    const response = await fetch('/api/todos/lists');
    
    if (!response.ok) {
      throw new Error('Failed to fetch lists');
    }

    return response.json();
  },

  async createTodoList(title: string, description?: string): Promise<TodoList> {
    const response = await fetch('/api/todos/lists', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title, description }),
    });

    if (!response.ok) {
      const errorData = await response.text();
      console.error('Create list error:', response.status, errorData);
      throw new Error(`Failed to create list: ${response.status} ${errorData}`);
    }

    return response.json();
  },

  async deleteTodoList(listId: string): Promise<void> {
    const response = await fetch(`/api/todos/lists/${listId}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      throw new Error('Failed to delete list');
    }
  },

  // Todo item operations
  async getTodoItems(listId: string): Promise<TodoItem[]> {
    const response = await fetch(`/api/todos/lists/${listId}/items`);
    
    if (!response.ok) {
      throw new Error('Failed to fetch items');
    }

    return response.json();
  },

  async createTodoItem(listId: string, title: string, description?: string): Promise<TodoItem> {
    const response = await fetch(`/api/todos/lists/${listId}/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title, description }),
    });

    if (!response.ok) {
      throw new Error('Failed to create item');
    }

    return response.json();
  },

  async updateTodoItem(itemId: string, updates: Partial<Pick<TodoItem, 'title' | 'description' | 'completed'>>): Promise<TodoItem> {
    const response = await fetch(`/api/todos/items/${itemId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(updates),
    });

    if (!response.ok) {
      throw new Error('Failed to update item');
    }

    return response.json();
  },

  async deleteTodoItem(itemId: string): Promise<void> {
    const response = await fetch(`/api/todos/items/${itemId}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      throw new Error('Failed to delete item');
    }
  },

  async reorderTodoItem(itemId: string, direction: 'up' | 'down'): Promise<void> {
    const response = await fetch(`/api/todos/items/${itemId}/reorder`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ direction }),
    });

    if (!response.ok) {
      throw new Error('Failed to reorder item');
    }
  },
};
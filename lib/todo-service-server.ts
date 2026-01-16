import { SupabaseClient } from "@supabase/supabase-js";
import type { TodoList, TodoItem, Profile } from "@/lib/types";

/**
 * Creates a todo service instance that uses the provided Supabase client.
 * The client should be created with a Clerk JWT token so that RLS policies
 * are enforced based on the user's identity.
 *
 * @param supabase - A Supabase client configured with the user's JWT
 * @returns Todo service methods that respect RLS policies
 */
export function createTodoService(supabase: SupabaseClient) {
  return {
    // Profile operations
    async createProfile(clerkUserId: string, email: string, name?: string): Promise<Profile> {
      const { data, error } = await supabase
        .from('profiles')
        .insert({
          clerk_user_id: clerkUserId,
          email,
          name
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },

    async getProfile(): Promise<Profile | null> {
      // RLS automatically filters to only the current user's profile
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .single();

      // PGRST116 = no rows found (user doesn't have a profile yet)
      if (error && error.code !== 'PGRST116') throw error;
      return data;
    },

    async ensureProfile(clerkUserId: string, email: string, name?: string): Promise<Profile> {
      let profile = await this.getProfile();
      if (!profile) {
        profile = await this.createProfile(clerkUserId, email, name);
      }
      return profile;
    },

    // Todo list operations
    async getTodoLists(): Promise<TodoList[]> {
      // RLS automatically filters to only the user's lists
      const { data, error } = await supabase
        .from('demo_todo_lists')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data || [];
    },

    async createTodoList(title: string, description?: string): Promise<TodoList> {
      // Get profile to get the owner_id (RLS validates the insert)
      const profile = await this.getProfile();
      if (!profile) throw new Error('Profile not found');

      const { data, error } = await supabase
        .from('demo_todo_lists')
        .insert({
          title,
          description,
          owner_id: profile.id
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },

    async deleteTodoList(listId: string): Promise<void> {
      // RLS validates the user owns this list
      const { error } = await supabase
        .from('demo_todo_lists')
        .delete()
        .eq('id', listId);

      if (error) throw error;
    },

    // Todo item operations
    async getTodoItems(listId: string): Promise<TodoItem[]> {
      // RLS automatically filters to items in lists the user owns
      const { data, error } = await supabase
        .from('demo_todo_items')
        .select('*')
        .eq('list_id', listId)
        .order('sort_order', { ascending: true });

      if (error) throw error;
      return data || [];
    },

    async createTodoItem(listId: string, title: string, description?: string): Promise<TodoItem> {
      // RLS validates the user owns the list
      const { data, error } = await supabase
        .from('demo_todo_items')
        .insert({
          list_id: listId,
          title,
          description
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },

    async updateTodoItem(itemId: string, updates: Partial<Pick<TodoItem, 'title' | 'description' | 'completed'>>): Promise<TodoItem> {
      // RLS validates the user owns the list containing this item
      const { data, error } = await supabase
        .from('demo_todo_items')
        .update(updates)
        .eq('id', itemId)
        .select()
        .single();

      if (error) throw error;
      return data;
    },

    async deleteTodoItem(itemId: string): Promise<void> {
      // RLS validates the user owns the list containing this item
      const { error } = await supabase
        .from('demo_todo_items')
        .delete()
        .eq('id', itemId);

      if (error) throw error;
    },

    async reorderTodoItem(itemId: string, direction: 'up' | 'down'): Promise<void> {
      // Get the item (RLS validates access)
      const { data: item, error: itemError } = await supabase
        .from('demo_todo_items')
        .select('id, list_id, sort_order')
        .eq('id', itemId)
        .single();

      if (itemError || !item) {
        throw new Error('Item not found or access denied');
      }

      // Get all items in the same list (RLS validates access)
      const { data: allItems } = await supabase
        .from('demo_todo_items')
        .select('id, sort_order')
        .eq('list_id', item.list_id)
        .order('sort_order', { ascending: true });

      if (!allItems || allItems.length < 2) return;

      const currentIndex = allItems.findIndex(i => i.id === itemId);
      if (currentIndex === -1) return;

      let targetIndex: number;
      if (direction === 'up') {
        if (currentIndex === 0) return;
        targetIndex = currentIndex - 1;
      } else {
        if (currentIndex === allItems.length - 1) return;
        targetIndex = currentIndex + 1;
      }

      // Swap sort_order values (RLS validates update access)
      const currentItem = allItems[currentIndex];
      const targetItem = allItems[targetIndex];

      await supabase
        .from('demo_todo_items')
        .update({ sort_order: targetItem.sort_order })
        .eq('id', currentItem.id);

      await supabase
        .from('demo_todo_items')
        .update({ sort_order: currentItem.sort_order })
        .eq('id', targetItem.id);
    }
  };
}

// Type for the todo service instance
export type TodoService = ReturnType<typeof createTodoService>;

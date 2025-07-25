import { createClient } from "@supabase/supabase-js";
import type { TodoList, TodoItem, Profile } from "@/lib/types";

// Server-side service with admin privileges
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export const todoServiceServer = {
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

  async getProfile(clerkUserId: string): Promise<Profile | null> {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('clerk_user_id', clerkUserId)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    return data;
  },

  async ensureProfile(clerkUserId: string, email: string, name?: string): Promise<Profile> {
    let profile = await this.getProfile(clerkUserId);
    if (!profile) {
      profile = await this.createProfile(clerkUserId, email, name);
    }
    return profile;
  },

  // Todo list operations
  async getTodoLists(clerkUserId: string): Promise<TodoList[]> {
    const profile = await this.getProfile(clerkUserId);
    if (!profile) return [];

    const { data, error } = await supabase
      .from('todo_lists')
      .select('*')
      .eq('owner_id', profile.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  },

  async createTodoList(clerkUserId: string, title: string, description?: string): Promise<TodoList> {
    const profile = await this.getProfile(clerkUserId);
    if (!profile) throw new Error('Profile not found');

    const { data, error } = await supabase
      .from('todo_lists')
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

  async deleteTodoList(clerkUserId: string, listId: string): Promise<void> {
    // Verify ownership
    const profile = await this.getProfile(clerkUserId);
    if (!profile) throw new Error('Profile not found');

    const { data: list } = await supabase
      .from('todo_lists')
      .select('owner_id')
      .eq('id', listId)
      .single();

    if (!list || list.owner_id !== profile.id) {
      throw new Error('List not found or access denied');
    }

    const { error } = await supabase
      .from('todo_lists')
      .delete()
      .eq('id', listId);

    if (error) throw error;
  },

  // Todo item operations
  async getTodoItems(clerkUserId: string, listId: string): Promise<TodoItem[]> {
    // Verify ownership
    const profile = await this.getProfile(clerkUserId);
    if (!profile) throw new Error('Profile not found');

    const { data: list } = await supabase
      .from('todo_lists')
      .select('owner_id')
      .eq('id', listId)
      .single();

    if (!list || list.owner_id !== profile.id) {
      throw new Error('List not found or access denied');
    }

    const { data, error } = await supabase
      .from('todo_items')
      .select('*')
      .eq('list_id', listId)
      .order('created_at', { ascending: true });

    if (error) throw error;
    return data || [];
  },

  async createTodoItem(clerkUserId: string, listId: string, title: string, description?: string): Promise<TodoItem> {
    // Verify ownership
    const profile = await this.getProfile(clerkUserId);
    if (!profile) throw new Error('Profile not found');

    const { data: list } = await supabase
      .from('todo_lists')
      .select('owner_id')
      .eq('id', listId)
      .single();

    if (!list || list.owner_id !== profile.id) {
      throw new Error('List not found or access denied');
    }

    const { data, error } = await supabase
      .from('todo_items')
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

  async updateTodoItem(clerkUserId: string, itemId: string, updates: Partial<Pick<TodoItem, 'title' | 'description' | 'completed'>>): Promise<TodoItem> {
    // Verify ownership
    const profile = await this.getProfile(clerkUserId);
    if (!profile) throw new Error('Profile not found');

    // Check if user owns the list containing this item
    const { data: item } = await supabase
      .from('todo_items')
      .select('list_id, todo_lists!inner(owner_id)')
      .eq('id', itemId)
      .single();

    if (!item || (item.todo_lists as any).owner_id !== profile.id) {
      throw new Error('Item not found or access denied');
    }

    const { data, error } = await supabase
      .from('todo_items')
      .update(updates)
      .eq('id', itemId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async deleteTodoItem(clerkUserId: string, itemId: string): Promise<void> {
    // Verify ownership
    const profile = await this.getProfile(clerkUserId);
    if (!profile) throw new Error('Profile not found');

    // Check if user owns the list containing this item
    const { data: item } = await supabase
      .from('todo_items')
      .select('list_id, todo_lists!inner(owner_id)')
      .eq('id', itemId)
      .single();

    if (!item || (item.todo_lists as any).owner_id !== profile.id) {
      throw new Error('Item not found or access denied');
    }

    const { error } = await supabase
      .from('todo_items')
      .delete()
      .eq('id', itemId);

    if (error) throw error;
  }
};
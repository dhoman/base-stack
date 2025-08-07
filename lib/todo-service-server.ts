import { createClient } from "@supabase/supabase-js";
import type { TodoList, TodoItem, Profile } from "@/lib/types";

// Type for joined query results - keeping for potential future use
// eslint-disable-next-line @typescript-eslint/no-unused-vars
interface ItemWithOwnership {
  id?: string;
  list_id: string;
  sort_order?: number;
  demo_todo_lists: { owner_id: string }[];
}

// Server-side service with admin privileges
// During build time, environment variables might not be available
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://localhost:54321';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'dummy-key';

const supabase = createClient(supabaseUrl, supabaseKey);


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
    console.log("todoServiceServer.getProfile - Looking for clerkUserId:", clerkUserId);
    
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('clerk_user_id', clerkUserId)
      .single();

    console.log("todoServiceServer.getProfile - Query result:", { data, error: error?.code, message: error?.message });
    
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
      .from('demo_todo_lists')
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

  async deleteTodoList(clerkUserId: string, listId: string): Promise<void> {
    // Verify ownership
    const profile = await this.getProfile(clerkUserId);
    if (!profile) throw new Error('Profile not found');

    const { data: list } = await supabase
      .from('demo_todo_lists')
      .select('owner_id')
      .eq('id', listId)
      .single();

    if (!list || list.owner_id !== profile.id) {
      throw new Error('List not found or access denied');
    }

    const { error } = await supabase
      .from('demo_todo_lists')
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
      .from('demo_todo_lists')
      .select('owner_id')
      .eq('id', listId)
      .single();

    if (!list || list.owner_id !== profile.id) {
      throw new Error('List not found or access denied');
    }

    const { data, error } = await supabase
      .from('demo_todo_items')
      .select('*')
      .eq('list_id', listId)
      .order('sort_order', { ascending: true });

    if (error) throw error;
    return data || [];
  },

  async createTodoItem(clerkUserId: string, listId: string, title: string, description?: string): Promise<TodoItem> {
    // Verify ownership
    const profile = await this.getProfile(clerkUserId);
    if (!profile) throw new Error('Profile not found');

    const { data: list } = await supabase
      .from('demo_todo_lists')
      .select('owner_id')
      .eq('id', listId)
      .single();

    if (!list || list.owner_id !== profile.id) {
      throw new Error('List not found or access denied');
    }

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

  async updateTodoItem(clerkUserId: string, itemId: string, updates: Partial<Pick<TodoItem, 'title' | 'description' | 'completed'>>): Promise<TodoItem> {
    // Verify ownership
    const profile = await this.getProfile(clerkUserId);
    if (!profile) throw new Error('Profile not found');

    // Check if user owns the list containing this item
    console.log("updateTodoItem - Checking ownership for itemId:", itemId, "profile.id:", profile.id);
    
    const { data: item, error: itemError } = await supabase
      .from('demo_todo_items')
      .select('list_id, demo_todo_lists!inner(owner_id)')
      .eq('id', itemId)
      .single();

    console.log("updateTodoItem - Item query result:", { item, itemError });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ownershipData = item as any;
    const actualOwnerId = ownershipData?.demo_todo_lists?.owner_id || ownershipData?.demo_todo_lists?.[0]?.owner_id;
    
    if (!item || actualOwnerId !== profile.id) {
      console.log("updateTodoItem - Access denied. Expected owner:", profile.id, "Actual owner:", actualOwnerId);
      throw new Error('Item not found or access denied');
    }

    const { data, error } = await supabase
      .from('demo_todo_items')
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
      .from('demo_todo_items')
      .select('list_id, demo_todo_lists!inner(owner_id)')
      .eq('id', itemId)
      .single();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ownershipData = item as any;
    const actualOwnerId = ownershipData?.demo_todo_lists?.owner_id || ownershipData?.demo_todo_lists?.[0]?.owner_id;
    
    if (!item || actualOwnerId !== profile.id) {
      throw new Error('Item not found or access denied');
    }

    const { error } = await supabase
      .from('demo_todo_items')
      .delete()
      .eq('id', itemId);

    if (error) throw error;
  },

  async reorderTodoItem(clerkUserId: string, itemId: string, direction: 'up' | 'down'): Promise<void> {
    // Verify ownership
    const profile = await this.getProfile(clerkUserId);
    if (!profile) throw new Error('Profile not found');

    // Get the item and verify ownership
    const { data: item } = await supabase
      .from('demo_todo_items')
      .select('id, list_id, sort_order, demo_todo_lists!inner(owner_id)')
      .eq('id', itemId)
      .single();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ownershipData = item as any;
    const actualOwnerId = ownershipData?.demo_todo_lists?.owner_id || ownershipData?.demo_todo_lists?.[0]?.owner_id;
    
    if (!item || actualOwnerId !== profile.id) {
      throw new Error('Item not found or access denied');
    }

    // Get all items in the same list, ordered by sort_order
    const { data: allItems } = await supabase
      .from('demo_todo_items')
      .select('id, sort_order')
      .eq('list_id', item.list_id)
      .order('sort_order', { ascending: true });

    if (!allItems || allItems.length < 2) return; // Can't reorder if less than 2 items

    const currentIndex = allItems.findIndex(i => i.id === itemId);
    if (currentIndex === -1) return;

    let targetIndex: number;
    if (direction === 'up') {
      if (currentIndex === 0) return; // Already at top
      targetIndex = currentIndex - 1;
    } else {
      if (currentIndex === allItems.length - 1) return; // Already at bottom
      targetIndex = currentIndex + 1;
    }

    // Swap sort_order values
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
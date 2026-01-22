-- Fix RLS infinite recursion by simplifying policies
-- The issue: demo_todo_lists references demo_todo_list_shares, which references demo_todo_lists

-- Drop the problematic policies
DROP POLICY IF EXISTS "Users can view shared demo lists" ON demo_todo_lists;
DROP POLICY IF EXISTS "Users can view shares for their demo lists" ON demo_todo_list_shares;
DROP POLICY IF EXISTS "Users can view items in shared demo lists" ON demo_todo_items;
DROP POLICY IF EXISTS "Users can insert items in shared demo lists with write permission" ON demo_todo_items;
DROP POLICY IF EXISTS "Users can update items in shared demo lists with write permission" ON demo_todo_items;
DROP POLICY IF EXISTS "Users can delete items in shared demo lists with write permission" ON demo_todo_items;

-- Create a security definer function to get the current user's profile ID
-- This avoids RLS checks on the profiles table during policy evaluation
CREATE OR REPLACE FUNCTION auth.current_user_profile_id()
RETURNS UUID
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub' LIMIT 1;
$$;

-- Create a security definer function to get list IDs the user owns
CREATE OR REPLACE FUNCTION auth.user_owned_list_ids()
RETURNS SETOF UUID
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT dl.id FROM demo_todo_lists dl
  JOIN profiles p ON dl.owner_id = p.id
  WHERE p.clerk_user_id = auth.jwt() ->> 'sub';
$$;

-- Create a security definer function to get list IDs shared with the user
CREATE OR REPLACE FUNCTION auth.user_shared_list_ids()
RETURNS SETOF UUID
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT dls.list_id FROM demo_todo_list_shares dls
  JOIN profiles p ON dls.shared_with_id = p.id
  WHERE p.clerk_user_id = auth.jwt() ->> 'sub';
$$;

-- Update profiles policies to use direct comparison (no recursion possible)
DROP POLICY IF EXISTS "Users can view their own profile" ON profiles;
DROP POLICY IF EXISTS "Users can insert their own profile" ON profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON profiles;

CREATE POLICY "Users can view their own profile" ON profiles
    FOR SELECT USING (clerk_user_id = auth.jwt() ->> 'sub');

CREATE POLICY "Users can insert their own profile" ON profiles
    FOR INSERT WITH CHECK (clerk_user_id = auth.jwt() ->> 'sub');

CREATE POLICY "Users can update their own profile" ON profiles
    FOR UPDATE USING (clerk_user_id = auth.jwt() ->> 'sub');

-- Update demo_todo_lists policies to use security definer functions
DROP POLICY IF EXISTS "Users can view their own demo lists" ON demo_todo_lists;
DROP POLICY IF EXISTS "Users can insert their own demo lists" ON demo_todo_lists;
DROP POLICY IF EXISTS "Users can update their own demo lists" ON demo_todo_lists;
DROP POLICY IF EXISTS "Users can delete their own demo lists" ON demo_todo_lists;

CREATE POLICY "Users can view their own demo lists" ON demo_todo_lists
    FOR SELECT USING (owner_id = auth.current_user_profile_id());

CREATE POLICY "Users can view shared demo lists" ON demo_todo_lists
    FOR SELECT USING (id IN (SELECT auth.user_shared_list_ids()));

CREATE POLICY "Users can insert their own demo lists" ON demo_todo_lists
    FOR INSERT WITH CHECK (owner_id = auth.current_user_profile_id());

CREATE POLICY "Users can update their own demo lists" ON demo_todo_lists
    FOR UPDATE USING (owner_id = auth.current_user_profile_id());

CREATE POLICY "Users can delete their own demo lists" ON demo_todo_lists
    FOR DELETE USING (owner_id = auth.current_user_profile_id());

-- Update demo_todo_items policies to use security definer functions
DROP POLICY IF EXISTS "Users can view items in their demo lists" ON demo_todo_items;
DROP POLICY IF EXISTS "Users can insert items in their demo lists" ON demo_todo_items;
DROP POLICY IF EXISTS "Users can update items in their demo lists" ON demo_todo_items;
DROP POLICY IF EXISTS "Users can delete items in their demo lists" ON demo_todo_items;

CREATE POLICY "Users can view items in their demo lists" ON demo_todo_items
    FOR SELECT USING (
        list_id IN (SELECT auth.user_owned_list_ids())
        OR list_id IN (SELECT auth.user_shared_list_ids())
    );

CREATE POLICY "Users can insert items in their demo lists" ON demo_todo_items
    FOR INSERT WITH CHECK (list_id IN (SELECT auth.user_owned_list_ids()));

CREATE POLICY "Users can insert items in shared demo lists" ON demo_todo_items
    FOR INSERT WITH CHECK (
        list_id IN (
            SELECT dls.list_id FROM demo_todo_list_shares dls
            JOIN profiles p ON dls.shared_with_id = p.id
            WHERE p.clerk_user_id = auth.jwt() ->> 'sub'
            AND dls.permission IN ('write', 'admin')
        )
    );

CREATE POLICY "Users can update items in their demo lists" ON demo_todo_items
    FOR UPDATE USING (list_id IN (SELECT auth.user_owned_list_ids()));

CREATE POLICY "Users can update items in shared demo lists" ON demo_todo_items
    FOR UPDATE USING (
        list_id IN (
            SELECT dls.list_id FROM demo_todo_list_shares dls
            JOIN profiles p ON dls.shared_with_id = p.id
            WHERE p.clerk_user_id = auth.jwt() ->> 'sub'
            AND dls.permission IN ('write', 'admin')
        )
    );

CREATE POLICY "Users can delete items in their demo lists" ON demo_todo_items
    FOR DELETE USING (list_id IN (SELECT auth.user_owned_list_ids()));

CREATE POLICY "Users can delete items in shared demo lists" ON demo_todo_items
    FOR DELETE USING (
        list_id IN (
            SELECT dls.list_id FROM demo_todo_list_shares dls
            JOIN profiles p ON dls.shared_with_id = p.id
            WHERE p.clerk_user_id = auth.jwt() ->> 'sub'
            AND dls.permission IN ('write', 'admin')
        )
    );

-- Update demo_todo_list_shares policies to use security definer functions
DROP POLICY IF EXISTS "Users can view demo shares they have access to" ON demo_todo_list_shares;
DROP POLICY IF EXISTS "Users can create shares for their demo lists" ON demo_todo_list_shares;
DROP POLICY IF EXISTS "Users can delete shares for their demo lists" ON demo_todo_list_shares;

CREATE POLICY "Users can view shares for their demo lists" ON demo_todo_list_shares
    FOR SELECT USING (list_id IN (SELECT auth.user_owned_list_ids()));

CREATE POLICY "Users can view demo shares they have access to" ON demo_todo_list_shares
    FOR SELECT USING (shared_with_id = auth.current_user_profile_id());

CREATE POLICY "Users can create shares for their demo lists" ON demo_todo_list_shares
    FOR INSERT WITH CHECK (list_id IN (SELECT auth.user_owned_list_ids()));

CREATE POLICY "Users can delete shares for their demo lists" ON demo_todo_list_shares
    FOR DELETE USING (list_id IN (SELECT auth.user_owned_list_ids()));

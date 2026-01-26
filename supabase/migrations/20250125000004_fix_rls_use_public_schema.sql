-- Fix: Move helper functions from auth schema to public schema
-- The auth schema is managed by Supabase and we cannot create functions there

-- Drop any functions that may have been created in auth schema (will silently fail if they don't exist)
DROP FUNCTION IF EXISTS auth.current_user_profile_id();
DROP FUNCTION IF EXISTS auth.user_owned_list_ids();
DROP FUNCTION IF EXISTS auth.user_shared_list_ids();

-- Create helper functions in public schema with SECURITY DEFINER
-- These bypass RLS when called, preventing infinite recursion

CREATE OR REPLACE FUNCTION public.current_user_profile_id()
RETURNS UUID
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub' LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.user_owned_list_ids()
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

CREATE OR REPLACE FUNCTION public.user_shared_list_ids()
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

-- Grant execute permissions to authenticated users
GRANT EXECUTE ON FUNCTION public.current_user_profile_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_owned_list_ids() TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_shared_list_ids() TO authenticated;

-- Drop ALL existing policies to start fresh
DROP POLICY IF EXISTS "Users can view their own profile" ON profiles;
DROP POLICY IF EXISTS "Users can insert their own profile" ON profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON profiles;

DROP POLICY IF EXISTS "Users can view their own demo lists" ON demo_todo_lists;
DROP POLICY IF EXISTS "Users can view shared demo lists" ON demo_todo_lists;
DROP POLICY IF EXISTS "Users can insert their own demo lists" ON demo_todo_lists;
DROP POLICY IF EXISTS "Users can update their own demo lists" ON demo_todo_lists;
DROP POLICY IF EXISTS "Users can delete their own demo lists" ON demo_todo_lists;

DROP POLICY IF EXISTS "Users can view items in their demo lists" ON demo_todo_items;
DROP POLICY IF EXISTS "Users can view items in shared demo lists" ON demo_todo_items;
DROP POLICY IF EXISTS "Users can insert items in their demo lists" ON demo_todo_items;
DROP POLICY IF EXISTS "Users can insert items in shared demo lists" ON demo_todo_items;
DROP POLICY IF EXISTS "Users can insert items in shared demo lists with write permission" ON demo_todo_items;
DROP POLICY IF EXISTS "Users can update items in their demo lists" ON demo_todo_items;
DROP POLICY IF EXISTS "Users can update items in shared demo lists" ON demo_todo_items;
DROP POLICY IF EXISTS "Users can update items in shared demo lists with write permission" ON demo_todo_items;
DROP POLICY IF EXISTS "Users can delete items in their demo lists" ON demo_todo_items;
DROP POLICY IF EXISTS "Users can delete items in shared demo lists" ON demo_todo_items;
DROP POLICY IF EXISTS "Users can delete items in shared demo lists with write permission" ON demo_todo_items;

DROP POLICY IF EXISTS "Users can view shares for their demo lists" ON demo_todo_list_shares;
DROP POLICY IF EXISTS "Users can view demo shares they have access to" ON demo_todo_list_shares;
DROP POLICY IF EXISTS "Users can create shares for their demo lists" ON demo_todo_list_shares;
DROP POLICY IF EXISTS "Users can delete shares for their demo lists" ON demo_todo_list_shares;

-- Recreate policies using public schema functions

-- Profiles policies (simple, no recursion)
CREATE POLICY "Users can view their own profile" ON profiles
    FOR SELECT USING (clerk_user_id = auth.jwt() ->> 'sub');

CREATE POLICY "Users can insert their own profile" ON profiles
    FOR INSERT WITH CHECK (clerk_user_id = auth.jwt() ->> 'sub');

CREATE POLICY "Users can update their own profile" ON profiles
    FOR UPDATE USING (clerk_user_id = auth.jwt() ->> 'sub');

-- Demo todo lists policies (use helper functions to avoid recursion)
CREATE POLICY "Users can view their own demo lists" ON demo_todo_lists
    FOR SELECT USING (owner_id = public.current_user_profile_id());

CREATE POLICY "Users can view shared demo lists" ON demo_todo_lists
    FOR SELECT USING (id IN (SELECT public.user_shared_list_ids()));

CREATE POLICY "Users can insert their own demo lists" ON demo_todo_lists
    FOR INSERT WITH CHECK (owner_id = public.current_user_profile_id());

CREATE POLICY "Users can update their own demo lists" ON demo_todo_lists
    FOR UPDATE USING (owner_id = public.current_user_profile_id());

CREATE POLICY "Users can delete their own demo lists" ON demo_todo_lists
    FOR DELETE USING (owner_id = public.current_user_profile_id());

-- Demo todo items policies
CREATE POLICY "Users can view items in their demo lists" ON demo_todo_items
    FOR SELECT USING (
        list_id IN (SELECT public.user_owned_list_ids())
        OR list_id IN (SELECT public.user_shared_list_ids())
    );

CREATE POLICY "Users can insert items in their demo lists" ON demo_todo_items
    FOR INSERT WITH CHECK (list_id IN (SELECT public.user_owned_list_ids()));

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
    FOR UPDATE USING (list_id IN (SELECT public.user_owned_list_ids()));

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
    FOR DELETE USING (list_id IN (SELECT public.user_owned_list_ids()));

CREATE POLICY "Users can delete items in shared demo lists" ON demo_todo_items
    FOR DELETE USING (
        list_id IN (
            SELECT dls.list_id FROM demo_todo_list_shares dls
            JOIN profiles p ON dls.shared_with_id = p.id
            WHERE p.clerk_user_id = auth.jwt() ->> 'sub'
            AND dls.permission IN ('write', 'admin')
        )
    );

-- Demo todo list shares policies
CREATE POLICY "Users can view shares for their demo lists" ON demo_todo_list_shares
    FOR SELECT USING (list_id IN (SELECT public.user_owned_list_ids()));

CREATE POLICY "Users can view demo shares they have access to" ON demo_todo_list_shares
    FOR SELECT USING (shared_with_id = public.current_user_profile_id());

CREATE POLICY "Users can create shares for their demo lists" ON demo_todo_list_shares
    FOR INSERT WITH CHECK (list_id IN (SELECT public.user_owned_list_ids()));

CREATE POLICY "Users can delete shares for their demo lists" ON demo_todo_list_shares
    FOR DELETE USING (list_id IN (SELECT public.user_owned_list_ids()));

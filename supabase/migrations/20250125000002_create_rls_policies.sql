-- Enable Row Level Security on all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE demo_todo_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE demo_todo_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE demo_todo_list_shares ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view their own profile" ON profiles
    FOR SELECT USING (auth.jwt() ->> 'sub' = clerk_user_id);

CREATE POLICY "Users can insert their own profile" ON profiles
    FOR INSERT WITH CHECK (auth.jwt() ->> 'sub' = clerk_user_id);

CREATE POLICY "Users can update their own profile" ON profiles
    FOR UPDATE USING (auth.jwt() ->> 'sub' = clerk_user_id);

-- Demo todo lists policies
CREATE POLICY "Users can view their own demo lists" ON demo_todo_lists
    FOR SELECT USING (
        owner_id IN (
            SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
        )
    );

CREATE POLICY "Users can view shared demo lists" ON demo_todo_lists
    FOR SELECT USING (
        id IN (
            SELECT list_id FROM demo_todo_list_shares 
            WHERE shared_with_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
        )
    );

CREATE POLICY "Users can insert their own demo lists" ON demo_todo_lists
    FOR INSERT WITH CHECK (
        owner_id IN (
            SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
        )
    );

CREATE POLICY "Users can update their own demo lists" ON demo_todo_lists
    FOR UPDATE USING (
        owner_id IN (
            SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
        )
    );

CREATE POLICY "Users can delete their own demo lists" ON demo_todo_lists
    FOR DELETE USING (
        owner_id IN (
            SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
        )
    );

-- Demo todo items policies
CREATE POLICY "Users can view items in their demo lists" ON demo_todo_items
    FOR SELECT USING (
        list_id IN (
            SELECT id FROM demo_todo_lists WHERE owner_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
        )
    );

CREATE POLICY "Users can view items in shared demo lists" ON demo_todo_items
    FOR SELECT USING (
        list_id IN (
            SELECT list_id FROM demo_todo_list_shares 
            WHERE shared_with_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
        )
    );

CREATE POLICY "Users can insert items in their demo lists" ON demo_todo_items
    FOR INSERT WITH CHECK (
        list_id IN (
            SELECT id FROM demo_todo_lists WHERE owner_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
        )
    );

CREATE POLICY "Users can insert items in shared demo lists with write permission" ON demo_todo_items
    FOR INSERT WITH CHECK (
        list_id IN (
            SELECT list_id FROM demo_todo_list_shares 
            WHERE shared_with_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
            AND permission IN ('write', 'admin')
        )
    );

CREATE POLICY "Users can update items in their demo lists" ON demo_todo_items
    FOR UPDATE USING (
        list_id IN (
            SELECT id FROM demo_todo_lists WHERE owner_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
        )
    );

CREATE POLICY "Users can update items in shared demo lists with write permission" ON demo_todo_items
    FOR UPDATE USING (
        list_id IN (
            SELECT list_id FROM demo_todo_list_shares 
            WHERE shared_with_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
            AND permission IN ('write', 'admin')
        )
    );

CREATE POLICY "Users can delete items in their demo lists" ON demo_todo_items
    FOR DELETE USING (
        list_id IN (
            SELECT id FROM demo_todo_lists WHERE owner_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
        )
    );

CREATE POLICY "Users can delete items in shared demo lists with write permission" ON demo_todo_items
    FOR DELETE USING (
        list_id IN (
            SELECT list_id FROM demo_todo_list_shares 
            WHERE shared_with_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
            AND permission IN ('write', 'admin')
        )
    );

-- Demo todo list shares policies
CREATE POLICY "Users can view shares for their demo lists" ON demo_todo_list_shares
    FOR SELECT USING (
        list_id IN (
            SELECT id FROM demo_todo_lists WHERE owner_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
        )
    );

CREATE POLICY "Users can view demo shares they have access to" ON demo_todo_list_shares
    FOR SELECT USING (
        shared_with_id IN (
            SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
        )
    );

CREATE POLICY "Users can create shares for their demo lists" ON demo_todo_list_shares
    FOR INSERT WITH CHECK (
        list_id IN (
            SELECT id FROM demo_todo_lists WHERE owner_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
        )
    );

CREATE POLICY "Users can delete shares for their demo lists" ON demo_todo_list_shares
    FOR DELETE USING (
        list_id IN (
            SELECT id FROM demo_todo_lists WHERE owner_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
        )
    );
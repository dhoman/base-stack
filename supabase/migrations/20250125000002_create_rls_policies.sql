-- Enable Row Level Security on all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE todo_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE todo_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE todo_list_shares ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view their own profile" ON profiles
    FOR SELECT USING (auth.jwt() ->> 'sub' = clerk_user_id);

CREATE POLICY "Users can insert their own profile" ON profiles
    FOR INSERT WITH CHECK (auth.jwt() ->> 'sub' = clerk_user_id);

CREATE POLICY "Users can update their own profile" ON profiles
    FOR UPDATE USING (auth.jwt() ->> 'sub' = clerk_user_id);

-- Todo lists policies
CREATE POLICY "Users can view their own lists" ON todo_lists
    FOR SELECT USING (
        owner_id IN (
            SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
        )
    );

CREATE POLICY "Users can view shared lists" ON todo_lists
    FOR SELECT USING (
        id IN (
            SELECT list_id FROM todo_list_shares 
            WHERE shared_with_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
        )
    );

CREATE POLICY "Users can insert their own lists" ON todo_lists
    FOR INSERT WITH CHECK (
        owner_id IN (
            SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
        )
    );

CREATE POLICY "Users can update their own lists" ON todo_lists
    FOR UPDATE USING (
        owner_id IN (
            SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
        )
    );

CREATE POLICY "Users can delete their own lists" ON todo_lists
    FOR DELETE USING (
        owner_id IN (
            SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
        )
    );

-- Todo items policies
CREATE POLICY "Users can view items in their lists" ON todo_items
    FOR SELECT USING (
        list_id IN (
            SELECT id FROM todo_lists WHERE owner_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
        )
    );

CREATE POLICY "Users can view items in shared lists" ON todo_items
    FOR SELECT USING (
        list_id IN (
            SELECT list_id FROM todo_list_shares 
            WHERE shared_with_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
        )
    );

CREATE POLICY "Users can insert items in their lists" ON todo_items
    FOR INSERT WITH CHECK (
        list_id IN (
            SELECT id FROM todo_lists WHERE owner_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
        )
    );

CREATE POLICY "Users can insert items in shared lists with write permission" ON todo_items
    FOR INSERT WITH CHECK (
        list_id IN (
            SELECT list_id FROM todo_list_shares 
            WHERE shared_with_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
            AND permission IN ('write', 'admin')
        )
    );

CREATE POLICY "Users can update items in their lists" ON todo_items
    FOR UPDATE USING (
        list_id IN (
            SELECT id FROM todo_lists WHERE owner_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
        )
    );

CREATE POLICY "Users can update items in shared lists with write permission" ON todo_items
    FOR UPDATE USING (
        list_id IN (
            SELECT list_id FROM todo_list_shares 
            WHERE shared_with_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
            AND permission IN ('write', 'admin')
        )
    );

CREATE POLICY "Users can delete items in their lists" ON todo_items
    FOR DELETE USING (
        list_id IN (
            SELECT id FROM todo_lists WHERE owner_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
        )
    );

CREATE POLICY "Users can delete items in shared lists with write permission" ON todo_items
    FOR DELETE USING (
        list_id IN (
            SELECT list_id FROM todo_list_shares 
            WHERE shared_with_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
            AND permission IN ('write', 'admin')
        )
    );

-- Todo list shares policies
CREATE POLICY "Users can view shares for their lists" ON todo_list_shares
    FOR SELECT USING (
        list_id IN (
            SELECT id FROM todo_lists WHERE owner_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
        )
    );

CREATE POLICY "Users can view shares they have access to" ON todo_list_shares
    FOR SELECT USING (
        shared_with_id IN (
            SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
        )
    );

CREATE POLICY "Users can create shares for their lists" ON todo_list_shares
    FOR INSERT WITH CHECK (
        list_id IN (
            SELECT id FROM todo_lists WHERE owner_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
        )
    );

CREATE POLICY "Users can delete shares for their lists" ON todo_list_shares
    FOR DELETE USING (
        list_id IN (
            SELECT id FROM todo_lists WHERE owner_id IN (
                SELECT id FROM profiles WHERE clerk_user_id = auth.jwt() ->> 'sub'
            )
        )
    );
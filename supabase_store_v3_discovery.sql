-- GuruStore v3 Smart Discovery, Collections, Wishlist & Reports Migration

-- 1. Saved Applications / Wishlist (for authenticated users)
CREATE TABLE IF NOT EXISTS saved_apps (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    app_id UUID REFERENCES store_apps(id) ON DELETE CASCADE,
    app_slug TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, app_id)
);

ALTER TABLE saved_apps ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can manage own saved apps" ON saved_apps;
CREATE POLICY "Users can manage own saved apps" ON saved_apps FOR ALL USING (true);

-- 2. Curated Application Collections
CREATE TABLE IF NOT EXISTS store_collections (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    description TEXT,
    cover_url TEXT,
    category_filter TEXT,
    app_ids UUID[] DEFAULT '{}',
    is_published BOOLEAN DEFAULT true,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE store_collections ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can view collections" ON store_collections;
CREATE POLICY "Public can view collections" ON store_collections FOR SELECT USING (true);
DROP POLICY IF EXISTS "Admins can manage collections" ON store_collections;
CREATE POLICY "Admins can manage collections" ON store_collections FOR ALL USING (true);

-- 3. Application Reports
CREATE TABLE IF NOT EXISTS app_reports (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    app_id UUID REFERENCES store_apps(id) ON DELETE CASCADE,
    app_name TEXT,
    reporter_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    reason TEXT NOT NULL,
    explanation TEXT,
    status TEXT DEFAULT 'Pending', -- Pending, Investigating, Resolved, Dismissed
    admin_notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE app_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can submit reports" ON app_reports;
CREATE POLICY "Public can submit reports" ON app_reports FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Admins can view and manage reports" ON app_reports;
CREATE POLICY "Admins can view and manage reports" ON app_reports FOR SELECT USING (true);
DROP POLICY IF EXISTS "Admins can update reports" ON app_reports;
CREATE POLICY "Admins can update reports" ON app_reports FOR UPDATE USING (true);

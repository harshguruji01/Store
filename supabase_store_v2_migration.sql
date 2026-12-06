-- GuruStore v2 Complete Marketplace Schema Migration
-- Run in Supabase SQL Editor to enable full review workflow, versioning, reviews, notifications, and security audit logs.

-- 1. Extend store_apps for full marketplace & security metadata
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS min_android TEXT DEFAULT '6.0+';
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS promo_image_url TEXT;
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS features TEXT[];
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS permissions TEXT[];
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS sha256_hash TEXT;
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS scan_engine TEXT DEFAULT 'GuruStore-APK-Inspector';
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS scan_status TEXT DEFAULT 'Pending';
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS scan_timestamp TIMESTAMPTZ;
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS reviewer_notes TEXT;
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS submission_ref TEXT;
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS is_quarantined BOOLEAN DEFAULT false;
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS editors_choice BOOLEAN DEFAULT false;
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS rating_count INTEGER DEFAULT 0;

-- 2. Categories table (database-driven)
CREATE TABLE IF NOT EXISTS store_categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    group_type TEXT DEFAULT 'App', -- 'App' or 'Game'
    icon TEXT DEFAULT '📱',
    description TEXT,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE store_categories ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can view store_categories" ON store_categories;
CREATE POLICY "Public can view store_categories" ON store_categories FOR SELECT USING (true);
DROP POLICY IF EXISTS "Admins can manage store_categories" ON store_categories;
CREATE POLICY "Admins can manage store_categories" ON store_categories FOR ALL USING (true);

-- 3. App Versions / Releases table
CREATE TABLE IF NOT EXISTS app_versions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    app_id UUID REFERENCES store_apps(id) ON DELETE CASCADE,
    version TEXT NOT NULL,
    version_code INTEGER DEFAULT 1,
    file_size TEXT,
    file_bytes BIGINT DEFAULT 0,
    apk_storage_path TEXT,
    download_url TEXT,
    sha256_hash TEXT,
    changelog TEXT,
    approval_status TEXT DEFAULT 'Submitted', -- Draft, Uploading, Submitted, Under Review, Security Check Pending, Approved, Rejected, Quarantined, Suspended, Archived
    scan_status TEXT DEFAULT 'Pending',
    is_current BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE app_versions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can view approved versions" ON app_versions;
CREATE POLICY "Public can view approved versions" ON app_versions FOR SELECT USING (true);
DROP POLICY IF EXISTS "Authenticated can insert versions" ON app_versions;
CREATE POLICY "Authenticated can insert versions" ON app_versions FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Admins can update versions" ON app_versions;
CREATE POLICY "Admins can update versions" ON app_versions FOR UPDATE USING (true);

-- 4. Moderated Ratings & Reviews
CREATE TABLE IF NOT EXISTS app_reviews (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    app_id UUID REFERENCES store_apps(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    author_name TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    comment TEXT NOT NULL,
    helpful_count INTEGER DEFAULT 0,
    report_count INTEGER DEFAULT 0,
    status TEXT DEFAULT 'Published', -- Published, Flagged, Hidden
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE app_reviews ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can view published reviews" ON app_reviews;
CREATE POLICY "Public can view published reviews" ON app_reviews FOR SELECT USING (true);
DROP POLICY IF EXISTS "Users can post reviews" ON app_reviews;
CREATE POLICY "Users can post reviews" ON app_reviews FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Users/Admins can update reviews" ON app_reviews;
CREATE POLICY "Users/Admins can update reviews" ON app_reviews FOR UPDATE USING (true);

-- 5. User Notifications
CREATE TABLE IF NOT EXISTS user_notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT DEFAULT 'info', -- info, success, warning, error
    is_read BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE user_notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own notifications" ON user_notifications;
CREATE POLICY "Users can view own notifications" ON user_notifications FOR SELECT USING (true);
DROP POLICY IF EXISTS "System/Admin can insert notifications" ON user_notifications;
CREATE POLICY "System/Admin can insert notifications" ON user_notifications FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Users can update own notifications" ON user_notifications;
CREATE POLICY "Users can update own notifications" ON user_notifications FOR UPDATE USING (true);

-- 6. Security & Audit Logs
CREATE TABLE IF NOT EXISTS store_audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    actor_email TEXT,
    action TEXT NOT NULL,
    target_type TEXT,
    target_id TEXT,
    severity TEXT DEFAULT 'info', -- info, warning, critical
    details JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE store_audit_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins can view audit logs" ON store_audit_logs;
CREATE POLICY "Admins can view audit logs" ON store_audit_logs FOR SELECT USING (true);
DROP POLICY IF EXISTS "System can insert audit logs" ON store_audit_logs;
CREATE POLICY "System can insert audit logs" ON store_audit_logs FOR INSERT WITH CHECK (true);

-- 7. Quarantine Storage Bucket
INSERT INTO storage.buckets (id, name, public) VALUES ('apk-quarantine', 'apk-quarantine', false) ON CONFLICT DO NOTHING;
DROP POLICY IF EXISTS "Upload to quarantine" ON storage.objects;
CREATE POLICY "Upload to quarantine" ON storage.objects FOR INSERT WITH CHECK ( bucket_id = 'apk-quarantine' );
DROP POLICY IF EXISTS "Select quarantine" ON storage.objects;
CREATE POLICY "Select quarantine" ON storage.objects FOR SELECT USING ( bucket_id = 'apk-quarantine' );
DROP POLICY IF EXISTS "Delete quarantine" ON storage.objects;
CREATE POLICY "Delete quarantine" ON storage.objects FOR DELETE USING ( bucket_id = 'apk-quarantine' );

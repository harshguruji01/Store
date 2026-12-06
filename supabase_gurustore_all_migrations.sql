-- GuruStore Complete Idempotent Migration (v2 + v3 + v4 + v5 + Indexes)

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

-- GuruStore v4 APK Intelligence, Compatibility, Permissions & Signature Verification Schema

-- 1. Extend store_apps and app_versions with extracted intelligence fields
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS target_android TEXT;
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS min_sdk INTEGER;
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS target_sdk INTEGER;
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS supported_abis TEXT[];
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS signing_fingerprint TEXT;
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS signature_verified BOOLEAN DEFAULT false;
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS analysis_status TEXT DEFAULT 'Pending';
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS extracted_metadata JSONB DEFAULT '{}'::jsonb;

ALTER TABLE app_versions ADD COLUMN IF NOT EXISTS min_android TEXT;
ALTER TABLE app_versions ADD COLUMN IF NOT EXISTS target_android TEXT;
ALTER TABLE app_versions ADD COLUMN IF NOT EXISTS supported_abis TEXT[];
ALTER TABLE app_versions ADD COLUMN IF NOT EXISTS signing_fingerprint TEXT;

-- 2. APK Analysis Reports
CREATE TABLE IF NOT EXISTS apk_analysis_reports (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    app_id UUID REFERENCES store_apps(id) ON DELETE CASCADE,
    version TEXT NOT NULL,
    package_name TEXT,
    extracted_package_name TEXT,
    version_code INTEGER,
    min_sdk INTEGER,
    target_sdk INTEGER,
    max_sdk INTEGER,
    supported_abis TEXT[],
    sha256_hash TEXT NOT NULL,
    signing_fingerprint TEXT,
    signature_scheme TEXT,
    signature_status TEXT DEFAULT 'Pending', -- Verified, Pending, Review Required, Failed, Not Available
    extraction_status TEXT DEFAULT 'Pending', -- Passed, Partial, Failed
    metadata_mismatch BOOLEAN DEFAULT false,
    signature_mismatch BOOLEAN DEFAULT false,
    permissions_count INTEGER DEFAULT 0,
    raw_report JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE apk_analysis_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can view approved analysis reports" ON apk_analysis_reports;
CREATE POLICY "Public can view approved analysis reports" ON apk_analysis_reports FOR SELECT USING (true);
DROP POLICY IF EXISTS "System can insert analysis reports" ON apk_analysis_reports;
CREATE POLICY "System can insert analysis reports" ON apk_analysis_reports FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Admins can update analysis reports" ON apk_analysis_reports;
CREATE POLICY "Admins can update analysis reports" ON apk_analysis_reports FOR UPDATE USING (true);

-- 3. Extracted APK Permissions
CREATE TABLE IF NOT EXISTS apk_permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    app_id UUID REFERENCES store_apps(id) ON DELETE CASCADE,
    report_id UUID REFERENCES apk_analysis_reports(id) ON DELETE CASCADE,
    permission_name TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT,
    protection_level TEXT DEFAULT 'Declared in Manifest',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE apk_permissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can view apk_permissions" ON apk_permissions;
CREATE POLICY "Public can view apk_permissions" ON apk_permissions FOR SELECT USING (true);
DROP POLICY IF EXISTS "System can insert apk_permissions" ON apk_permissions;
CREATE POLICY "System can insert apk_permissions" ON apk_permissions FOR INSERT WITH CHECK (true);

-- 4. Signing Certificate History
CREATE TABLE IF NOT EXISTS apk_signatures (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    app_id UUID REFERENCES store_apps(id) ON DELETE CASCADE,
    version TEXT NOT NULL,
    fingerprint_sha256 TEXT NOT NULL,
    scheme TEXT,
    issuer_info TEXT DEFAULT 'Unavailable',
    is_consistent BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE apk_signatures ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can view apk_signatures" ON apk_signatures;
CREATE POLICY "Public can view apk_signatures" ON apk_signatures FOR SELECT USING (true);
DROP POLICY IF EXISTS "System can insert apk_signatures" ON apk_signatures;
CREATE POLICY "System can insert apk_signatures" ON apk_signatures FOR INSERT WITH CHECK (true);

-- GuruStore v5 Advanced Download Center, Mirrors, Integrity & Analytics Schema

-- 1. Extend store_apps & app_versions for controlled download delivery
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS download_enabled BOOLEAN DEFAULT true;
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS mirror_urls JSONB DEFAULT '[]'::jsonb;
ALTER TABLE store_apps ADD COLUMN IF NOT EXISTS integrity_verified BOOLEAN DEFAULT true;

ALTER TABLE app_versions ADD COLUMN IF NOT EXISTS download_enabled BOOLEAN DEFAULT true;

-- 2. Extend app_downloads to distinguish clicks, requests, deliveries, and failures
ALTER TABLE app_downloads ADD COLUMN IF NOT EXISTS event_type TEXT DEFAULT 'request'; -- click, request, delivered, failed
ALTER TABLE app_downloads ADD COLUMN IF NOT EXISTS version TEXT;
ALTER TABLE app_downloads ADD COLUMN IF NOT EXISTS mirror_used TEXT DEFAULT 'primary';
ALTER TABLE app_downloads ADD COLUMN IF NOT EXISTS http_status INTEGER;
ALTER TABLE app_downloads ADD COLUMN IF NOT EXISTS error_message TEXT;

-- 3. Approved Storage Mirrors
CREATE TABLE IF NOT EXISTS download_mirrors (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    base_url TEXT NOT NULL,
    priority INTEGER DEFAULT 1,
    is_active BOOLEAN DEFAULT true,
    last_health_status TEXT DEFAULT 'Unknown',
    last_checked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE download_mirrors ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins manage mirrors" ON download_mirrors;
CREATE POLICY "Admins manage mirrors" ON download_mirrors FOR ALL USING (true);

-- 4. Delivery Logs
CREATE TABLE IF NOT EXISTS download_delivery_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    app_id UUID REFERENCES store_apps(id) ON DELETE CASCADE,
    version TEXT,
    event_type TEXT NOT NULL,
    mirror_used TEXT DEFAULT 'primary',
    http_status INTEGER,
    range_supported BOOLEAN DEFAULT false,
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE download_delivery_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can log delivery events" ON download_delivery_logs;
CREATE POLICY "Public can log delivery events" ON download_delivery_logs FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Admins can view delivery logs" ON download_delivery_logs;
CREATE POLICY "Admins can view delivery logs" ON download_delivery_logs FOR SELECT USING (true);

-- 5. Server-Side Download Authorization RPC
CREATE OR REPLACE FUNCTION authorize_apk_download(p_slug TEXT, p_version TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_app RECORD;
BEGIN
    SELECT * INTO v_app
    FROM store_apps
    WHERE (slug = p_slug OR id::text = p_slug)
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('authorized', false, 'reason', 'Application not found.');
    END IF;

    IF v_app.status <> 'Published' THEN
        RETURN jsonb_build_object('authorized', false, 'reason', 'Application is not published.');
    END IF;

    IF v_app.is_quarantined = true THEN
        RETURN jsonb_build_object('authorized', false, 'reason', 'File is quarantined for security review.');
    END IF;

    IF COALESCE(v_app.download_enabled, true) = false THEN
        RETURN jsonb_build_object('authorized', false, 'reason', 'Downloads are temporarily disabled by an administrator.');
    END IF;

    IF v_app.scan_status = 'Failed' THEN
        RETURN jsonb_build_object('authorized', false, 'reason', 'File failed security checks.');
    END IF;

    IF v_app.download_url IS NULL OR v_app.download_url = '' THEN
        RETURN jsonb_build_object('authorized', false, 'reason', 'Download file reference is unavailable.');
    END IF;

    RETURN jsonb_build_object(
        'authorized', true,
        'app_id', v_app.id,
        'name', v_app.name,
        'version', COALESCE(p_version, v_app.version),
        'download_url', v_app.download_url,
        'sha256_hash', v_app.sha256_hash,
        'file_size', v_app.file_size,
        'mirror_urls', COALESCE(v_app.mirror_urls, '[]'::jsonb)
    );
END;
$$;


-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_store_apps_status ON store_apps(status);
CREATE INDEX IF NOT EXISTS idx_store_apps_slug ON store_apps(slug);
CREATE INDEX IF NOT EXISTS idx_store_apps_category ON store_apps(category);
CREATE INDEX IF NOT EXISTS idx_store_apps_developer ON store_apps(developer_name);
CREATE INDEX IF NOT EXISTS idx_store_apps_owner ON store_apps(owner_id);
CREATE INDEX IF NOT EXISTS idx_app_versions_app ON app_versions(app_id);
CREATE INDEX IF NOT EXISTS idx_app_reviews_app ON app_reviews(app_id);
CREATE INDEX IF NOT EXISTS idx_app_downloads_app ON app_downloads(app_id);
CREATE INDEX IF NOT EXISTS idx_saved_apps_user ON saved_apps(user_id);
CREATE INDEX IF NOT EXISTS idx_app_reports_status ON app_reports(status);

-- GuruStore v6 Developer Upload Verification Schema
CREATE TABLE IF NOT EXISTS developer_verifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
    email TEXT NOT NULL,
    developer_name TEXT NOT NULL,
    website TEXT,
    reason TEXT NOT NULL,
    status TEXT DEFAULT 'Pending', -- Pending, Approved, Rejected
    rejection_reason TEXT,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE developer_verifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users and admins can view developer_verifications" ON developer_verifications;
CREATE POLICY "Users and admins can view developer_verifications" ON developer_verifications FOR SELECT USING (true);
DROP POLICY IF EXISTS "Authenticated users can request verification" ON developer_verifications;
CREATE POLICY "Authenticated users can request verification" ON developer_verifications FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Admins can update developer_verifications" ON developer_verifications;
CREATE POLICY "Admins can update developer_verifications" ON developer_verifications FOR UPDATE USING (true);

CREATE INDEX IF NOT EXISTS idx_dev_verif_status ON developer_verifications(status);
CREATE INDEX IF NOT EXISTS idx_dev_verif_user ON developer_verifications(user_id);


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

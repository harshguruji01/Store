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

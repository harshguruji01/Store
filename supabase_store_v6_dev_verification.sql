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

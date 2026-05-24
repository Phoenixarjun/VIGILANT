ALTER TABLE audit_records ADD COLUMN IF NOT EXISTS resolution_status VARCHAR(20);
ALTER TABLE audit_records ADD COLUMN IF NOT EXISTS investigator_id VARCHAR(100);
ALTER TABLE audit_records ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMP WITH TIME ZONE;

CREATE INDEX IF NOT EXISTS idx_audit_resolution_status ON audit_records(resolution_status);

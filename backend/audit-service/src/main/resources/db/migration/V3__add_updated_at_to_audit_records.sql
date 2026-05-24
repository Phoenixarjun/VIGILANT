-- V3: Add updated_at column for upsert-based queue resurfacing
-- When a duplicate transaction arrives with a different decision, we update
-- updated_at so the record resurfaces at the top of the sorted queue.

ALTER TABLE audit_records ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE;

-- Backfill: existing records get updated_at = created_at
UPDATE audit_records SET updated_at = created_at WHERE updated_at IS NULL;

-- Now enforce NOT NULL
ALTER TABLE audit_records ALTER COLUMN updated_at SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_updated_at ON audit_records(updated_at DESC);

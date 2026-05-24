-- V1__create_audit_records.sql
-- Initial schema for audit_records table

CREATE TABLE IF NOT EXISTS audit_records (
    id UUID PRIMARY KEY,
    transaction_id VARCHAR(100) NOT NULL UNIQUE,
    user_id VARCHAR(100),
    decision VARCHAR(20) NOT NULL,
    risk_score INTEGER NOT NULL,
    full_payload TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

-- Indexes for query performance
CREATE INDEX IF NOT EXISTS idx_audit_transaction_id 
    ON audit_records(transaction_id);

CREATE INDEX IF NOT EXISTS idx_audit_created_at 
    ON audit_records(created_at);

-- Index for decision analytics
CREATE INDEX IF NOT EXISTS idx_audit_decision 
    ON audit_records(decision);
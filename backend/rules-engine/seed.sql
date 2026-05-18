-- VIGILANT Rules Engine — Seed Data
-- Create table if it doesn't exist (since this runs before GORM AutoMigrate)
CREATE TABLE IF NOT EXISTS rules (
    id VARCHAR(50) PRIMARY KEY,
    tenant_id VARCHAR(100) NOT NULL DEFAULT 'global',
    name VARCHAR(255) NOT NULL,
    category VARCHAR(100) NOT NULL,
    condition_json TEXT NOT NULL,
    score_modifier INTEGER NOT NULL DEFAULT 0,
    action INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    description TEXT
);

CREATE INDEX IF NOT EXISTS idx_rules_tenant_id ON rules(tenant_id);

INSERT INTO rules (id, tenant_id, name, category, condition_json, score_modifier, action, is_active, description)
VALUES
  ('VEL-001', 'global', 'High Value Transaction', 'velocity',
   '{"field":"amount","operator":"gt","value":10000}', 50, 3, true,
   'Transaction exceeds $10,000 - immediate BLOCK'),

  ('VEL-002', 'global', 'Velocity Burst', 'velocity',
   '{"field":"transaction_count_24h","operator":"gt","value":10}', 25, 1, true,
   'More than 10 transactions in 24 hours'),

  ('ACC-001', 'global', 'New Account', 'account',
   '{"field":"account_age_days","operator":"lt","value":7}', 50, 2, true,
   'Account less than 7 days old'),

  ('RISK-001', 'global', 'High Chargeback Rate', 'risk',
   '{"field":"historical_chargeback_rate","operator":"gt","value":0.1}', 100, 3, true,
   'Chargeback rate > 10% - CRITICAL'),

  ('RISK-002', 'global', 'New Profile Spike', 'risk',
   '{"field":"is_new_profile","operator":"eq","value":true}', 10, 0, true,
   'First transaction for new profile');

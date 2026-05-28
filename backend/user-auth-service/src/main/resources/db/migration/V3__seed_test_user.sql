-- Seed a test admin user for local development / trace verification
-- Password: 'password123' hashed with BCrypt (12 rounds)
INSERT INTO users (id, employee_id, first_name, last_name, email, password_hash, role, account_status, requires_password_change)
VALUES (
    'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    'EMP-001',
    'Test',
    'Admin',
    'admin@vigilant.dev',
    '$2a$12$LJ3m4ys3uz0b9V8bSLaOZu/FEBpJwJFGDvLfVHxoYgyqGToFSHLfG',
    'ADMIN',
    'ACTIVE',
    false
)
ON CONFLICT (email) DO NOTHING;

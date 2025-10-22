SET search_path TO evalify_schema, public;

-- Insert default admin (example hash from original file)
INSERT INTO users (email, username, password_hash, first_name, last_name, role, is_active)
VALUES ('admin@evalify.com', 'admin', 'scrypt:32768:8:1$gUBLqztfTkqB0g6D$e3c7e8a5f0b3d2e1a4c6f8b2d1e3a5c7f9b1d3e5a7c9f1b3d5e7a9c1f3b5d7e9a1c3e5f7b9d1e3f5a7c9b1d3', 'System', 'Administrator', 'admin', true)
ON CONFLICT DO NOTHING;

INSERT INTO user_profiles (user_id, organization, bio)
SELECT id, 'Evalify Platform', 'System administrator account'
FROM users WHERE email='admin@evalify.com'
ON CONFLICT DO NOTHING;
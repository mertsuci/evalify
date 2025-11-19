SET search_path TO evalify_schema, public;

-- Insert default admin (updated hash for password 'admin123')
INSERT INTO users (email, username, password_hash, first_name, last_name, role, is_active)
VALUES ('admin@s3mini.com', 'admin', 'scrypt:32768:8:1$Tvfo0dCyZK2i8Svi$63f1807b3f6f650d952b54d7056986985199f4fce26a9ca0998ade454040348d3431c944bce2578726f3c0c916e3f7ff1bdd4e78c21165673240707d1f861bdb', 'System', 'Administrator', 'admin', true)
ON CONFLICT DO NOTHING;

INSERT INTO user_profiles (user_id, organization, bio)
SELECT id, 'Evalify Platform', 'System administrator account'
FROM users WHERE email='admin@s3mini.com'
ON CONFLICT DO NOTHING;
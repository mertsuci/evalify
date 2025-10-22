SET search_path TO evalify_schema, public;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA evalify_schema TO evalify_admin;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA evalify_schema TO evalify_admin;
GRANT USAGE ON SCHEMA evalify_schema TO evalify_admin;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA evalify_schema TO evalify_admin;
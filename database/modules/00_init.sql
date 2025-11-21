-- =====================================================
-- EVALIFY DATABASE INITIALIZATION
-- Schema and Function Definitions
-- =====================================================

-- Create schema for better organization
CREATE SCHEMA IF NOT EXISTS evalify_schema;

-- Set default schema
SET search_path TO evalify_schema, public;

-- =====================================================
-- FUNCTION FOR UPDATED_AT TIMESTAMPS
-- =====================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

\echo 'Schema and functions initialized'

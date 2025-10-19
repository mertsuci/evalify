-- Evalify Research Platform Database Initialization Script
-- This script creates the initial database structure for the Evalify platform

-- Create the main database (this will be handled by Docker environment variables)
-- CREATE DATABASE evalify_research_database;

-- Connect to the database
\c evalify_research_database;

-- Create schema for better organization
CREATE SCHEMA IF NOT EXISTS evalify_schema;

-- Set default schema
SET search_path TO evalify_schema, public;

-- Create userData table with specified fields
CREATE TABLE IF NOT EXISTS userData (
    user_id SERIAL PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    title VARCHAR(150),
    organization VARCHAR(200),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    is_active BOOLEAN DEFAULT TRUE
);

-- Create index for better performance
CREATE INDEX IF NOT EXISTS idx_userData_email ON userData(email);
CREATE INDEX IF NOT EXISTS idx_userData_organization ON userData(organization);

-- Create trigger to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_userData_updated_at 
    BEFORE UPDATE ON userData 
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();

-- Insert sample data for testing
INSERT INTO userData (first_name, last_name, email, password_hash, title, organization) VALUES
('Ahmet', 'Büyükberber', 'ahmet@evalify.com', '$2b$12$example_hash_1', 'Lead Developer', 'Evalify Research Team'),
('Atakan', 'Kaya', 'atakan@evalify.com', '$2b$12$example_hash_2', 'Frontend Developer', 'Evalify Research Team'),
('Burkay', 'Tunçtürk', 'burkay@evalify.com', '$2b$12$example_hash_3', 'Backend Developer', 'Evalify Research Team'),
('Melike', 'Kara', 'melike@evalify.com', '$2b$12$example_hash_4', 'UI/UX Designer', 'Evalify Research Team'),
('Mert', 'Suci', 'mert@evalify.com', '$2b$12$example_hash_5', 'Database Architect', 'Evalify Research Team');

-- Create additional tables for the Evalify platform structure

-- Roles table for better role management
CREATE TABLE IF NOT EXISTS user_roles (
    role_id SERIAL PRIMARY KEY,
    role_name VARCHAR(50) UNIQUE NOT NULL,
    role_description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO user_roles (role_name, role_description) VALUES
('admin', 'System administrator with full access'),
('researcher', 'Researcher who can create and manage studies'),
('participant', 'Study participant who evaluates artifacts'),
('reviewer', 'Reviewer who validates study results'),
('project_manager', 'Manager who oversees multiple researchers');

-- User role assignments
CREATE TABLE IF NOT EXISTS user_role_assignments (
    assignment_id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES userData(user_id) ON DELETE CASCADE,
    role_id INTEGER REFERENCES user_roles(role_id) ON DELETE CASCADE,
    assigned_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, role_id)
);

-- Grant permissions to the database user
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA evalify_schema TO evalify_admin;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA evalify_schema TO evalify_admin;
GRANT USAGE ON SCHEMA evalify_schema TO evalify_admin;

-- Print success message
\echo 'Database initialization completed successfully!'
\echo 'Database: evalify_research_database'
\echo 'Schema: evalify_schema'
\echo 'Main table: userData'
\echo 'Sample users added: 5 team members'
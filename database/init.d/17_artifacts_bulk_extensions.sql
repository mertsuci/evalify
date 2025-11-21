-- ============================================================================
-- Bulk Upload Extensions for Artifacts
-- ============================================================================
-- This migration adds support for bulk artifact uploads via ZIP files
-- Created: 2025-11-18
-- Part of: Phase 1 - Bulk Artifact Upload Feature
-- ============================================================================

SET search_path TO evalify_schema, public;

-- ============================================================================
-- Table: bulk_uploads
-- Purpose: Track bulk upload operations for audit, debugging, and progress monitoring
-- ============================================================================
CREATE TABLE IF NOT EXISTS bulk_uploads (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    collection_id INTEGER REFERENCES artifact_collections(id) ON DELETE SET NULL,
    zip_filename VARCHAR(255) NOT NULL,
    total_files INTEGER NOT NULL DEFAULT 0,
    successful_uploads INTEGER DEFAULT 0,
    failed_uploads INTEGER DEFAULT 0,
    status VARCHAR(50) DEFAULT 'processing' CHECK (status IN ('processing', 'completed', 'failed', 'cancelled')),
    error_log JSONB DEFAULT '[]'::jsonb, -- Array of {filename: str, error: str}
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP,
    CONSTRAINT check_file_counts CHECK (successful_uploads + failed_uploads <= total_files)
);

-- Add index for querying user's bulk uploads
CREATE INDEX IF NOT EXISTS idx_bulk_uploads_user_id ON bulk_uploads(user_id);
CREATE INDEX IF NOT EXISTS idx_bulk_uploads_collection_id ON bulk_uploads(collection_id);
CREATE INDEX IF NOT EXISTS idx_bulk_uploads_status ON bulk_uploads(status);
CREATE INDEX IF NOT EXISTS idx_bulk_uploads_created_at ON bulk_uploads(created_at DESC);

-- ============================================================================
-- Alter Table: artifacts
-- Purpose: Track which artifacts came from bulk uploads for audit purposes
-- ============================================================================
-- Check if column already exists before adding (idempotent migration)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'evalify_schema'
        AND table_name = 'artifacts'
        AND column_name = 'bulk_upload_id'
    ) THEN
        ALTER TABLE evalify_schema.artifacts
        ADD COLUMN bulk_upload_id INTEGER REFERENCES bulk_uploads(id) ON DELETE SET NULL;

        -- Add index for querying artifacts by bulk upload
        CREATE INDEX idx_artifacts_bulk_upload_id ON artifacts(bulk_upload_id);
    END IF;
END $$;

-- ============================================================================
-- Comments for Documentation
-- ============================================================================
COMMENT ON TABLE bulk_uploads IS 'Tracks bulk artifact upload operations via ZIP files';
COMMENT ON COLUMN bulk_uploads.user_id IS 'User who initiated the bulk upload';
COMMENT ON COLUMN bulk_uploads.collection_id IS 'Collection created/used for the uploaded artifacts';
COMMENT ON COLUMN bulk_uploads.zip_filename IS 'Original filename of the uploaded ZIP file';
COMMENT ON COLUMN bulk_uploads.total_files IS 'Total number of files found in the ZIP';
COMMENT ON COLUMN bulk_uploads.successful_uploads IS 'Number of artifacts successfully created';
COMMENT ON COLUMN bulk_uploads.failed_uploads IS 'Number of files that failed to upload';
COMMENT ON COLUMN bulk_uploads.status IS 'Current status: processing, completed, failed, or cancelled';
COMMENT ON COLUMN bulk_uploads.error_log IS 'JSON array of error objects for failed uploads';
COMMENT ON COLUMN bulk_uploads.created_at IS 'When the bulk upload was initiated';
COMMENT ON COLUMN bulk_uploads.completed_at IS 'When the bulk upload finished (success or failure)';

COMMENT ON COLUMN artifacts.bulk_upload_id IS 'Reference to bulk upload operation (if artifact was bulk uploaded)';

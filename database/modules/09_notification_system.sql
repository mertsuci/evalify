-- =====================================================
-- NOTIFICATION SYSTEM TABLES
-- In-app notifications and email queue
-- =====================================================

SET search_path TO evalify_schema, public;

-- Notification types enum
CREATE TYPE notification_type AS ENUM (
    'user_registration',
    'study_invitation',
    'task_assigned',
    'task_reminder',
    'quiz_result',
    'enrollment_approved',
    'enrollment_rejected',
    'deadline_approaching',
    'study_completed',
    'review_feedback'
);

-- Notifications table
CREATE TABLE notifications (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type notification_type NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    action_url VARCHAR(500),
    is_read BOOLEAN DEFAULT false,
    read_at TIMESTAMP,
    metadata JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Email queue for async sending
CREATE TABLE email_queue (
    id SERIAL PRIMARY KEY,
    recipient_email VARCHAR(255) NOT NULL,
    subject VARCHAR(255) NOT NULL,
    body_html TEXT,
    body_text TEXT,
    status VARCHAR(20) DEFAULT 'pending', -- 'pending', 'sending', 'sent', 'failed'
    attempts INTEGER DEFAULT 0,
    sent_at TIMESTAMP,
    error_message TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    scheduled_for TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Comments
COMMENT ON TABLE notifications IS 'In-app notifications for users';
COMMENT ON TABLE email_queue IS 'Queue for asynchronous email sending';

\echo 'Notification system tables created'

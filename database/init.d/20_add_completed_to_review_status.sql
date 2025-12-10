-- Add 'completed' value to review_status enum if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 
        FROM pg_enum 
        WHERE enumtypid = 'evalify_schema.review_status'::regtype 
        AND enumlabel = 'completed'
    ) THEN
        ALTER TYPE evalify_schema.review_status ADD VALUE 'completed';
    END IF;
END$$;

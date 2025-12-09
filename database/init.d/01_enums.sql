SET search_path TO evalify_schema, public;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'artifact_type') THEN
    CREATE TYPE artifact_type AS ENUM (
      'source_code','test_case','uml_diagram','requirements_doc','bug_report',
      'documentation','design_diagram','user_story','other'
    );
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'generation_method') THEN
    CREATE TYPE generation_method AS ENUM ('human', 'ai_generated', 'hybrid', 'external_tool');
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'study_status') THEN
    CREATE TYPE study_status AS ENUM ('draft','active','in_progress','paused','completed','archived');
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'quiz_type') THEN
    CREATE TYPE quiz_type AS ENUM ('background','competency','screening','custom');
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'question_type') THEN
    CREATE TYPE question_type AS ENUM ('multiple_choice','true_false','short_answer','code_snippet','rating_scale','open_ended');
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'enrollment_status') THEN
    CREATE TYPE enrollment_status AS ENUM ('invited','quiz_completed','approved','rejected','active','completed','dropped');
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'task_type') THEN
    CREATE TYPE task_type AS ENUM ('side_by_side','three_way','single_artifact','sequential','comparative','four_way');
  END IF;
END$$;

-- Add four_way if task_type already exists (for existing databases)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum 
    WHERE enumtypid = 'evalify_schema.task_type'::regtype 
    AND enumlabel = 'four_way'
  ) THEN
    ALTER TYPE evalify_schema.task_type ADD VALUE 'four_way';
  END IF;
EXCEPTION
  WHEN invalid_schema_name THEN NULL;
  WHEN undefined_object THEN NULL;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'evaluation_method') THEN
    CREATE TYPE evaluation_method AS ENUM ('multiple_choice','rating','ranking','annotation','questionnaire','mixed');
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'evaluation_status') THEN
    CREATE TYPE evaluation_status AS ENUM ('not_started','in_progress','completed','submitted');
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'review_status') THEN
    CREATE TYPE review_status AS ENUM ('pending','in_review','approved','rejected','flagged');
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'notification_type') THEN
    CREATE TYPE notification_type AS ENUM (
      'study_invitation','task_assigned','task_reminder','quiz_result','enrollment_approved',
      'enrollment_rejected','deadline_approaching','study_completed','review_feedback','study_created',
      'reviewer_invitation','quiz_completed','evaluation_completed','system','pm_invitation'
    );
  END IF;
END$$;

-- Add pm_invitation if notification_type already exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum 
    WHERE enumtypid = 'evalify_schema.notification_type'::regtype 
    AND enumlabel = 'pm_invitation'
  ) THEN
    ALTER TYPE evalify_schema.notification_type ADD VALUE 'pm_invitation';
  END IF;
END$$;
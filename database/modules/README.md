# Database Modular Structure

This directory contains the modular SQL files for the Evalify database schema. The schema is split into 14 separate files for better organization, maintainability, and team collaboration.

## Module Loading Order

The modules are loaded in a specific order by `../init-database.sql`:

### 1. Initialization
- **00_init.sql** - Creates schema and defines trigger functions

### 2. Core Tables (Feature Categories)
- **01_user_management.sql** - Users and profiles (2 tables)
- **02_artifact_management.sql** - Artifacts, tags, metrics (3 tables + 2 enums)
- **03_study_management.sql** - Studies and study artifacts (2 tables + 1 enum)
- **04_quiz_assessment.sql** - Quizzes and questions (4 tables + 2 enums)
- **05_participant_management.sql** - Participants and quiz attempts (3 tables + 1 enum)
- **06_evaluation_tasks.sql** - Evaluation tasks and criteria (3 tables + 2 enums)
- **07_evaluations_results.sql** - Evaluations, ratings, annotations (4 tables + 1 enum)
- **08_review_management.sql** - Reviews and comments (2 tables + 1 enum)
- **09_notification_system.sql** - Notifications and email queue (2 tables + 1 enum)
- **10_analytics_reporting.sql** - Dashboards and reports (2 tables)

### 3. Optimization
- **90_indexes.sql** - Performance indexes for all tables
- **91_views.sql** - Common query views (4 views)

### 4. Initial Data
- **99_initial_data.sql** - Default admin user and permissions

## Total Schema Components

- **Tables**: 37
- **Views**: 4
- **Enums**: 9
- **Indexes**: ~20
- **Triggers**: 12 (updated_at triggers)

## How to Modify the Schema

### Adding a New Table

1. Determine which category the table belongs to
2. Edit the appropriate module file (01-10)
3. Add table definition with proper foreign keys
4. Add trigger if table has `updated_at` column
5. Add comment documentation
6. Update `90_indexes.sql` if indexes are needed
7. Rebuild database (see below)

### Adding a New View

1. Edit `91_views.sql`
2. Add view definition with proper JOINs
3. Rebuild database

### Adding a New Enum

1. Edit the appropriate feature module file
2. Add enum definition before tables that use it
3. Rebuild database

### Creating a New Module

1. Create new file with naming convention: `NN_feature_name.sql`
2. Add to `../init-database.sql` in the appropriate section
3. Update `../dockerfile` if needed (should auto-copy with `modules/` directory)
4. Update this README

## Rebuilding the Database

After modifying any module:

```bash
# Stop containers
docker-compose down

# Remove old database volume
docker volume rm evalify_database_data

# Rebuild and start
docker-compose up --build
```

## Testing Individual Modules

You can test individual modules by connecting to a PostgreSQL database and running:

```bash
psql -U evalify_admin -d evalify_research_database -f modules/01_user_management.sql
```

Note: Modules have dependencies on earlier modules, so they must be run in order.

## Module Dependencies

```
00_init.sql (no dependencies)
  ↓
01_user_management.sql (requires 00)
  ↓
02_artifact_management.sql (requires 01 - users FK)
03_study_management.sql (requires 01, 02)
04_quiz_assessment.sql (requires 01)
05_participant_management.sql (requires 01, 03, 04)
06_evaluation_tasks.sql (requires 02, 03)
07_evaluations_results.sql (requires 01, 02, 06)
08_review_management.sql (requires 01, 07)
09_notification_system.sql (requires 01)
10_analytics_reporting.sql (requires 01, 03)
  ↓
90_indexes.sql (requires all table modules)
91_views.sql (requires all table modules)
  ↓
99_initial_data.sql (requires 01)
```

## File Naming Convention

- **00-09**: Core initialization
- **01-10**: Feature category tables
- **90-98**: Optimization (indexes, views, functions)
- **99**: Initial/seed data

## Benefits of This Structure

1. **Maintainability**: Easy to find and modify specific features
2. **Team Collaboration**: Reduces merge conflicts when multiple developers work on different features
3. **Testing**: Can test individual modules independently
4. **Documentation**: Each file serves as documentation for its feature area
5. **Scalability**: Easy to add new modules without affecting existing ones
6. **Code Review**: Smaller, focused files are easier to review
7. **Selective Loading**: Can choose which modules to load for different environments

## Common Tasks

### Find Which Module Contains a Table

| Table Name | Module File |
|-----------|------------|
| users, user_profiles | 01_user_management.sql |
| artifacts, artifact_tags, artifact_metrics | 02_artifact_management.sql |
| studies, study_artifacts | 03_study_management.sql |
| quizzes, questions, quiz_questions, study_quizzes | 04_quiz_assessment.sql |
| study_participants, quiz_attempts, question_responses | 05_participant_management.sql |
| evaluation_tasks, task_artifacts, rating_criteria | 06_evaluation_tasks.sql |
| evaluations, artifact_ratings, annotations, evaluation_comments | 07_evaluations_results.sql |
| evaluation_reviews, review_comments | 08_review_management.sql |
| notifications, email_queue | 09_notification_system.sql |
| dashboard_configs, generated_reports | 10_analytics_reporting.sql |

### Find Which Module Contains an Enum

| Enum Name | Module File |
|-----------|------------|
| artifact_type, generation_method | 02_artifact_management.sql |
| study_status | 03_study_management.sql |
| quiz_type, question_type | 04_quiz_assessment.sql |
| enrollment_status | 05_participant_management.sql |
| task_type, evaluation_method | 06_evaluation_tasks.sql |
| evaluation_status | 07_evaluations_results.sql |
| review_status | 08_review_management.sql |
| notification_type | 09_notification_system.sql |

## Version History

- **v1.0** - Initial modular structure created (14 files, 37 tables, 4 views, 9 enums)

## Contact

For questions about the database structure, refer to the main project documentation in `../CLAUDE.md` or contact the Evalify development team.

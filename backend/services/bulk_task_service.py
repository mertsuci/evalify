"""
Bulk Task Creation Service
===========================
Handles ZIP + CSV upload to create multiple tasks from a template.

Flow:
1. Extract ZIP → Create artifacts → Create collection
2. Parse CSV → Validate mappings
3. Create tasks using template + CSV rows

Author: Evalify Team
Created: 2025-11-18
"""

import os
import zipfile
import hashlib
import tempfile
import shutil
import mimetypes
from datetime import datetime
from typing import Dict, List, Tuple, Optional
from werkzeug.utils import secure_filename
import psycopg2
from psycopg2.extras import RealDictCursor, Json
import logging

# Import our CSV parser
import sys
sys.path.append(os.path.dirname(os.path.dirname(__file__)))
from utils.csv_parser import parse_csv_file

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# File type validation (same as bulk_upload_service)
# Comprehensive list of allowed file extensions for artifact uploads
ALLOWED_EXTENSIONS = {
    # Source code files
    'java', 'py', 'js', 'ts', 'tsx', 'jsx', 'cpp', 'c', 'h', 'cs', 'go', 'rs', 'rb', 'php', 'swift', 'kt',
    # Style/markup files
    'css', 'scss', 'html', 'xml', 'json', 'yaml', 'yml',
    # Documentation files
    'txt', 'md', 'pdf', 'doc', 'docx', 'csv', 'pkl',
    # Image files
    'png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp'
}
MAX_ZIP_SIZE = 500 * 1024 * 1024  # 500MB


def allowed_file(filename: str) -> bool:
    """Check if file extension is allowed"""
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS


def get_file_hash(file_path: str) -> str:
    """Calculate SHA-256 hash of file"""
    sha256_hash = hashlib.sha256()
    with open(file_path, "rb") as f:
        for byte_block in iter(lambda: f.read(4096), b""):
            sha256_hash.update(byte_block)
    return sha256_hash.hexdigest()


def detect_artifact_type(filename: str) -> str:
    """Auto-detect artifact type from file extension"""
    ext = filename.rsplit('.', 1)[1].lower() if '.' in filename else ''

    type_map = {
        'java': 'source_code', 'py': 'source_code', 'cpp': 'source_code',
        'c': 'source_code', 'cs': 'source_code', 'js': 'source_code',
        'ts': 'source_code', 'h': 'source_code',
        'pdf': 'requirements_doc', 'txt': 'documentation',
        'png': 'uml_diagram', 'jpg': 'uml_diagram', 'jpeg': 'uml_diagram', 'gif': 'uml_diagram'
    }

    return type_map.get(ext, 'other')


def detect_programming_language(filename: str) -> Optional[str]:
    """Detect programming language from file extension"""
    ext = filename.rsplit('.', 1)[1].lower() if '.' in filename else ''

    lang_map = {
        'java': 'Java', 'py': 'Python', 'cpp': 'C++',
        'c': 'C', 'cs': 'C#', 'js': 'JavaScript',
        'ts': 'TypeScript', 'h': 'C/C++'
    }

    return lang_map.get(ext, None)


class BulkTaskCreationService:
    """Service for creating multiple tasks from ZIP + CSV"""

    def __init__(self, conn, study_id: int, user_id: int, upload_base: str):
        self.conn = conn
        self.study_id = study_id
        self.user_id = user_id
        self.upload_base = upload_base
        self.bulk_creation_id: Optional[int] = None
        self.collection_id: Optional[int] = None
        self.artifact_map: Dict[str, int] = {}  # filename -> artifact_id

    def process_bulk_task_creation(
        self,
        zip_path: str,
        zip_filename: str,
        csv_content: str,
        csv_filename: str,
        template_id: int,
        collection_name: Optional[str] = None
    ) -> Dict:
        """
        Main method to process bulk task creation.

        Args:
            zip_path: Path to uploaded ZIP file
            zip_filename: Original ZIP filename
            csv_content: CSV file content as string
            csv_filename: Original CSV filename
            template_id: Task template ID to use
            collection_name: Optional collection name (default: auto-generated)

        Returns:
            Dictionary with results
        """
        error_log = []
        temp_dir = None

        try:
            # 1. Load template
            template = self._load_template(template_id)
            if not template:
                return {
                    'success': False,
                    'error': f'Template {template_id} not found'
                }

            # 2. Parse CSV
            logger.info("Parsing CSV...")
            success, csv_rows, csv_errors, csv_summary = parse_csv_file(
                csv_content,
                template['task_type']
            )

            if not success:
                return {
                    'success': False,
                    'error': 'CSV validation failed',
                    'csv_errors': csv_errors
                }

            # 3. Extract ZIP
            logger.info("Extracting ZIP...")
            temp_dir, zip_filenames, extract_error = self._extract_zip(zip_path)

            if extract_error:
                return {
                    'success': False,
                    'error': extract_error
                }

            # 4. Validate CSV artifacts exist in ZIP
            logger.info("Validating CSV against ZIP...")
            from utils.csv_parser import CSVParser
            parser = CSVParser(csv_content, template['task_type'])
            parser.parse()

            valid, missing_files = parser.validate_against_zip(zip_filenames)
            if not valid:
                return {
                    'success': False,
                    'error': 'CSV references artifacts not in ZIP',
                    'missing_files': missing_files
                }

            # 5. Create bulk_task_creations record
            self.bulk_creation_id = self._create_bulk_creation_record(
                zip_filename,
                csv_filename,
                len(csv_rows),
                len(zip_filenames),
                template_id
            )

            # 6. Create collection
            if not collection_name:
                collection_name = f"Bulk Upload - {datetime.now().strftime('%Y-%m-%d %H:%M')}"

            self.collection_id = self._create_collection(collection_name)

            # 7. Create artifacts from ZIP
            logger.info(f"Creating {len(zip_filenames)} artifacts...")
            self._create_artifacts_from_zip(temp_dir, zip_filenames)

            # 8. Create tasks from CSV
            logger.info(f"Creating {len(csv_rows)} tasks from CSV...")
            successful_tasks, failed_tasks = self._create_tasks_from_csv(
                csv_rows,
                template,
                error_log
            )

            # 9. Update bulk creation record
            self._update_bulk_creation_record(
                'completed' if successful_tasks > 0 else 'failed',
                successful_tasks,
                failed_tasks,
                error_log
            )

            # 10. Update template usage count
            self._increment_template_usage(template_id)

            return {
                'success': True,
                'bulk_creation_id': self.bulk_creation_id,
                'collection_id': self.collection_id,
                'collection_name': collection_name,
                'total_artifacts': len(zip_filenames),
                'total_csv_rows': len(csv_rows),
                'successful_tasks': successful_tasks,
                'failed_tasks': failed_tasks,
                'errors': error_log,
                'csv_summary': csv_summary
            }

        except Exception as e:
            logger.error(f"Bulk task creation error: {str(e)}")

            if self.bulk_creation_id:
                self._update_bulk_creation_record('failed', 0, 0, [{'error': str(e)}])

            return {
                'success': False,
                'error': f'Bulk task creation failed: {str(e)}'
            }

        finally:
            # Cleanup temp directory
            if temp_dir and os.path.exists(temp_dir):
                try:
                    shutil.rmtree(temp_dir)
                    logger.info(f"Cleaned up temp directory: {temp_dir}")
                except Exception as e:
                    logger.error(f"Failed to cleanup temp dir: {str(e)}")

    def _load_template(self, template_id: int) -> Optional[Dict]:
        """Load task template from database"""
        try:
            with self.conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute("""
                    SELECT *
                    FROM evalify_schema.task_templates
                    WHERE id = %s AND (created_by = %s OR is_public = true)
                """, (template_id, self.user_id))

                return cur.fetchone()

        except Exception as e:
            logger.error(f"Error loading template: {str(e)}")
            return None

    def _extract_zip(self, zip_path: str) -> Tuple[Optional[str], List[str], Optional[str]]:
        """Extract ZIP and return temp dir, filenames, error"""
        try:
            if not zipfile.is_zipfile(zip_path):
                return None, [], "File is not a valid ZIP archive"

            temp_dir = tempfile.mkdtemp(prefix='bulk_task_')

            with zipfile.ZipFile(zip_path, 'r') as zip_ref:
                # Security: check for path traversal
                for zip_info in zip_ref.infolist():
                    if '..' in zip_info.filename or zip_info.filename.startswith('/'):
                        return None, [], f"Invalid file path in ZIP: {zip_info.filename}"

                zip_ref.extractall(temp_dir)

            # Get all files (not directories)
            filenames = []
            for root, dirs, files in os.walk(temp_dir):
                # Skip __MACOSX directory
                if '__MACOSX' in root:
                    continue

                for filename in files:
                    # Skip macOS hidden files
                    if filename.startswith('._') or filename == '.DS_Store':
                        continue

                    # Only add files with allowed extensions
                    if allowed_file(filename):
                        filenames.append(filename)

            logger.info(f"Extracted {len(filenames)} valid files from ZIP")
            return temp_dir, filenames, None

        except Exception as e:
            return None, [], f"Failed to extract ZIP: {str(e)}"

    def _create_bulk_creation_record(
        self,
        zip_filename: str,
        csv_filename: str,
        total_csv_rows: int,
        total_artifacts: int,
        template_id: int
    ) -> int:
        """Create bulk_task_creations record"""
        with self.conn.cursor() as cur:
            cur.execute("""
                INSERT INTO evalify_schema.bulk_task_creations (
                    study_id, user_id, template_id, zip_filename, csv_filename,
                    total_csv_rows, total_artifacts_uploaded, status, created_at
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, 'processing', NOW())
                RETURNING id
            """, (
                self.study_id, self.user_id, template_id,
                zip_filename, csv_filename, total_csv_rows, total_artifacts
            ))

            bulk_id = cur.fetchone()[0]
            self.conn.commit()
            return bulk_id

    def _create_collection(self, collection_name: str) -> int:
        """Create artifact collection"""
        with self.conn.cursor() as cur:
            cur.execute("""
                INSERT INTO evalify_schema.artifact_collections (
                    name, description, created_by, created_at, updated_at
                )
                VALUES (%s, %s, %s, NOW(), NOW())
                RETURNING id
            """, (
                collection_name,
                f"Bulk upload collection created for study ID {self.study_id}",
                self.user_id
            ))

            collection_id = cur.fetchone()[0]
            self.conn.commit()

            # Update bulk_task_creations with collection_id
            with self.conn.cursor() as cur2:
                cur2.execute("""
                    UPDATE evalify_schema.bulk_task_creations
                    SET collection_id = %s
                    WHERE id = %s
                """, (collection_id, self.bulk_creation_id))
                self.conn.commit()

            return collection_id

    def _create_artifacts_from_zip(self, temp_dir: str, filenames: List[str]):
        """Create artifact records from extracted files"""
        for filename in filenames:
            try:
                # Find file in temp directory
                file_path = None
                for root, dirs, files in os.walk(temp_dir):
                    if filename in files:
                        file_path = os.path.join(root, filename)
                        break

                if not file_path:
                    logger.warning(f"File {filename} not found in extracted ZIP")
                    continue

                # Get file info
                file_size = os.path.getsize(file_path)
                file_hash = get_file_hash(file_path)
                artifact_type = detect_artifact_type(filename)
                programming_language = detect_programming_language(filename)
                
                # Detect mime type
                mime_type, _ = mimetypes.guess_type(filename)
                if not mime_type:
                    mime_type = 'application/octet-stream'

                # Save to permanent storage
                permanent_path = self._save_artifact_file(file_path, filename)

                # Create database record
                artifact_id = self._create_artifact_record(
                    filename,
                    permanent_path,
                    file_size,
                    file_hash,
                    artifact_type,
                    programming_language,
                    mime_type
                )

                # Add to collection
                self._add_artifact_to_collection(artifact_id)

                # Map filename to artifact_id
                self.artifact_map[filename] = artifact_id

                logger.info(f"Created artifact: {filename} (ID: {artifact_id})")

            except Exception as e:
                logger.error(f"Error creating artifact {filename}: {str(e)}")

    def _save_artifact_file(self, temp_path: str, filename: str) -> str:
        """Save artifact file to permanent storage"""
        safe_name = secure_filename(filename)
        today = datetime.now().strftime('%Y/%m/%d')
        artifact_dir = os.path.join(self.upload_base, today)
        os.makedirs(artifact_dir, exist_ok=True)

        timestamp = datetime.now().strftime('%H%M%S%f')
        final_name = f"{timestamp}_{safe_name}"
        final_path = os.path.join(artifact_dir, final_name)

        shutil.copy2(temp_path, final_path)
        return final_path

    def _create_artifact_record(
        self,
        title: str,
        file_path: str,
        file_size: int,
        file_hash: str,
        artifact_type: str,
        programming_language: Optional[str],
        mime_type: str = "application/octet-stream"
    ) -> int:
        """Create artifact database record"""
        with self.conn.cursor() as cur:
            cur.execute("""
                INSERT INTO evalify_schema.artifacts (
                    title, description, type, file_path, storage_type,
                    file_size, file_hash, programming_language,
                    generation_method, uploaded_by, mime_type, created_at, updated_at
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, NOW(), NOW())
                RETURNING id
            """, (
                title,
                f"Bulk uploaded from ZIP",
                artifact_type,
                file_path,
                'filesystem',
                file_size,
                file_hash,
                programming_language,
                'human',
                self.user_id,
                mime_type
            ))

            artifact_id = cur.fetchone()[0]
            self.conn.commit()
            return artifact_id

    def _add_artifact_to_collection(self, artifact_id: int):
        """Add artifact to collection"""
        with self.conn.cursor() as cur:
            cur.execute("""
                INSERT INTO evalify_schema.collection_artifacts (
                    collection_id, artifact_id, added_at
                )
                VALUES (%s, %s, NOW())
            """, (self.collection_id, artifact_id))
            self.conn.commit()

    def _create_tasks_from_csv(
        self,
        csv_rows: List[Dict],
        template: Dict,
        error_log: List[Dict]
    ) -> Tuple[int, int]:
        """Create tasks from CSV rows using template"""
        successful = 0
        failed = 0

        for row in csv_rows:
            try:
                row_num = row.get('_row_number', '?')

                # Get artifact IDs and filenames from CSV
                artifact_ids = []
                artifact_filenames = {}
                for i in range(1, 5):  # Support up to 4 artifacts
                    filename = row.get(f'artifact_{i}', '').strip()
                    if filename:
                        artifact_id = self.artifact_map.get(filename)
                        if artifact_id:
                            artifact_ids.append(artifact_id)
                            artifact_filenames[f'artifact{i}'] = filename
                        else:
                            raise ValueError(f"Artifact {filename} not found in uploaded files")

                if not artifact_ids:
                    raise ValueError("No artifacts found for this row")

                # Use template's instructions and apply placeholder substitution
                instructions = self._substitute_placeholders(
                    template['instructions_template'],
                    artifact_filenames
                )

                # Apply placeholder substitution to rating_criteria question prompts if present
                rating_criteria = template.get('rating_criteria', [])
                if rating_criteria:
                    rating_criteria = self._substitute_placeholders_in_criteria(
                        rating_criteria,
                        artifact_filenames
                    )

                # Create task
                task_id = self._create_task(
                    template,
                    instructions,
                    artifact_ids,
                    rating_criteria
                )

                successful += 1
                logger.info(f"Created task from CSV row {row_num} (Task ID: {task_id})")

            except Exception as e:
                failed += 1
                error_log.append({
                    'row': row_num,
                    'error': str(e)
                })
                logger.error(f"Failed to create task from row {row_num}: {str(e)}")

        return successful, failed

    def _substitute_placeholders(self, text: str, artifact_filenames: Dict[str, str]) -> str:
        """
        Replace placeholders like {artifact1}, {artifact2}, etc. with actual artifact filenames.
        
        Args:
            text: Text containing placeholders
            artifact_filenames: Dict mapping 'artifact1', 'artifact2', etc. to actual filenames
        
        Returns:
            Text with placeholders replaced
        """
        if not text:
            return text
        
        result = text
        for placeholder, filename in artifact_filenames.items():
            # Replace both {artifact1} and {artifact_1} formats
            result = result.replace(f'{{{placeholder}}}', filename)
            result = result.replace(f'{{{placeholder.replace("artifact", "artifact_")}}}', filename)
        
        return result

    def _substitute_placeholders_in_criteria(
        self,
        criteria: List[Dict],
        artifact_filenames: Dict[str, str]
    ) -> List[Dict]:
        """
        Apply placeholder substitution to rating criteria prompts and descriptions.
        
        Args:
            criteria: List of rating criteria dicts
            artifact_filenames: Dict mapping 'artifact1', 'artifact2', etc. to actual filenames
        
        Returns:
            Updated criteria with placeholders replaced
        """
        if not criteria:
            return criteria
        
        updated_criteria = []
        for criterion in criteria:
            updated = dict(criterion)
            
            # Substitute in various text fields
            for field in ['prompt', 'description', 'criterion_name', 'annotation_hint', 'placeholder']:
                if field in updated and updated[field]:
                    updated[field] = self._substitute_placeholders(updated[field], artifact_filenames)
            
            # Handle options array for multiple choice questions
            if 'options' in updated and isinstance(updated['options'], list):
                updated['options'] = [
                    self._substitute_placeholders(opt, artifact_filenames) if isinstance(opt, str) else opt
                    for opt in updated['options']
                ]
            
            updated_criteria.append(updated)
        
        return updated_criteria

    def _create_task(
        self,
        template: Dict,
        instructions: str,
        artifact_ids: List[int],
        rating_criteria: List[Dict] = None
    ) -> int:
        """Create a single evaluation task"""
        # Use provided rating_criteria (with substitutions) or fall back to template's original
        criteria_to_use = rating_criteria if rating_criteria is not None else template.get('rating_criteria', [])
        
        with self.conn.cursor() as cur:
            # Create evaluation task
            cur.execute("""
                INSERT INTO evalify_schema.evaluation_tasks (
                    study_id, template_id, bulk_creation_id,
                    title, description, task_type, evaluation_method,
                    instructions, time_limit_minutes, is_required,
                    randomize_artifacts, allow_skip, rating_criteria,
                    created_at, updated_at
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, NOW(), NOW())
                RETURNING id
            """, (
                self.study_id,
                template['id'],
                self.bulk_creation_id,
                template['name'],
                template.get('description', ''),
                template['task_type'],
                template['evaluation_method'],
                instructions,
                template.get('time_limit_minutes'),
                template.get('is_required', True),
                template.get('randomize_artifacts', False),
                template.get('allow_skip', False),
                Json(criteria_to_use)
            ))

            task_id = cur.fetchone()[0]

            # Link artifacts to task
            for position, artifact_id in enumerate(artifact_ids, start=1):
                cur.execute("""
                    INSERT INTO evalify_schema.task_artifacts (
                        task_id, artifact_id, display_position, group_id
                    )
                    VALUES (%s, %s, %s, 1)
                """, (task_id, artifact_id, position))

            self.conn.commit()
            return task_id

    def _update_bulk_creation_record(
        self,
        status: str,
        successful_tasks: int,
        failed_tasks: int,
        error_log: List[Dict]
    ):
        """Update bulk_task_creations record with results"""
        with self.conn.cursor() as cur:
            cur.execute("""
                UPDATE evalify_schema.bulk_task_creations
                SET status = %s,
                    successful_tasks = %s,
                    failed_tasks = %s,
                    error_log = %s,
                    completed_at = NOW()
                WHERE id = %s
            """, (status, successful_tasks, failed_tasks, Json(error_log), self.bulk_creation_id))
            self.conn.commit()

    def _increment_template_usage(self, template_id: int):
        """Increment template usage counter"""
        with self.conn.cursor() as cur:
            cur.execute("""
                UPDATE evalify_schema.task_templates
                SET usage_count = usage_count + 1
                WHERE id = %s
            """, (template_id,))
            self.conn.commit()

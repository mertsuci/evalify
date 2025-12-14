"""
Bulk Upload Service for Evalify
================================
Handles ZIP file extraction and bulk artifact creation.

This service processes ZIP files containing multiple artifacts, validates each file,
creates artifact records in the database, and tracks the upload progress.

Author: Evalify Team
Created: 2025-11-18
Part of: Phase 1 - Bulk Artifact Upload Feature
"""

import os
import zipfile
import hashlib
import shutil
import tempfile
import mimetypes
from datetime import datetime
from typing import Dict, List, Tuple, Optional
from werkzeug.utils import secure_filename
import psycopg2
from pathlib import Path
import logging

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Constants (should match app.py)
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
MAX_INDIVIDUAL_FILE_SIZE = 100 * 1024 * 1024  # 100MB per file
MAX_TOTAL_EXTRACTED_SIZE = 1 * 1024 * 1024 * 1024  # 1GB total (prevent ZIP bombs)


def allowed_file(filename: str) -> bool:
    """Check if file extension is allowed."""
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS


def get_file_hash(file_path: str) -> str:
    """Calculate SHA-256 hash of file."""
    sha256_hash = hashlib.sha256()
    with open(file_path, "rb") as f:
        for byte_block in iter(lambda: f.read(4096), b""):
            sha256_hash.update(byte_block)
    return sha256_hash.hexdigest()


def detect_artifact_type(filename: str) -> str:
    """
    Auto-detect artifact type from file extension.
    Returns artifact_type enum value.
    """
    ext = filename.rsplit('.', 1)[1].lower() if '.' in filename else ''

    # Source code extensions
    source_code_exts = {'java', 'py', 'cpp', 'c', 'cs', 'js', 'ts', 'h'}
    if ext in source_code_exts:
        return 'source_code'

    # Document extensions
    if ext in {'pdf', 'txt'}:
        return 'requirements_doc'

    # Image/diagram extensions
    if ext in {'png', 'jpg', 'jpeg', 'gif'}:
        return 'uml_diagram'

    # Default
    return 'other'


def detect_programming_language(filename: str) -> Optional[str]:
    """Detect programming language from file extension."""
    ext = filename.rsplit('.', 1)[1].lower() if '.' in filename else ''

    language_map = {
        'java': 'Java',
        'py': 'Python',
        'cpp': 'C++',
        'c': 'C',
        'cs': 'C#',
        'js': 'JavaScript',
        'ts': 'TypeScript',
        'h': 'C/C++',
    }

    return language_map.get(ext, None)


def validate_zip_file(zip_path: str) -> Tuple[bool, Optional[str], int]:
    """
    Validate ZIP file before extraction.

    Returns:
        (is_valid, error_message, file_count)
    """
    # Check file size
    if os.path.getsize(zip_path) > MAX_ZIP_SIZE:
        return False, f"ZIP file exceeds maximum size of {MAX_ZIP_SIZE / (1024*1024)}MB", 0

    # Check if it's a valid ZIP
    if not zipfile.is_zipfile(zip_path):
        return False, "File is not a valid ZIP archive", 0

    try:
        with zipfile.ZipFile(zip_path, 'r') as zip_ref:
            # Check for path traversal attacks
            for zip_info in zip_ref.infolist():
                # Prevent path traversal
                if '..' in zip_info.filename or zip_info.filename.startswith('/'):
                    return False, f"Invalid file path in ZIP: {zip_info.filename}", 0

                # Check individual file size
                if zip_info.file_size > MAX_INDIVIDUAL_FILE_SIZE:
                    return False, f"File {zip_info.filename} exceeds maximum size of {MAX_INDIVIDUAL_FILE_SIZE / (1024*1024)}MB", 0

            # Check total extracted size (prevent ZIP bombs)
            total_size = sum(zip_info.file_size for zip_info in zip_ref.infolist())
            if total_size > MAX_TOTAL_EXTRACTED_SIZE:
                return False, f"Total extracted size exceeds maximum of {MAX_TOTAL_EXTRACTED_SIZE / (1024*1024*1024)}GB", 0

            # Count valid files
            file_count = len([f for f in zip_ref.namelist() if not f.endswith('/')])

            return True, None, file_count

    except zipfile.BadZipFile:
        return False, "Corrupted ZIP file", 0
    except Exception as e:
        return False, f"Error validating ZIP: {str(e)}", 0


def extract_zip_to_temp(zip_path: str) -> Tuple[Optional[str], Optional[str]]:
    """
    Extract ZIP file to temporary directory.

    Returns:
        (temp_dir_path, error_message)
    """
    try:
        # Create temporary directory
        temp_dir = tempfile.mkdtemp(prefix='bulk_upload_')

        with zipfile.ZipFile(zip_path, 'r') as zip_ref:
            zip_ref.extractall(temp_dir)

        logger.info(f"Extracted ZIP to {temp_dir}")
        return temp_dir, None

    except Exception as e:
        logger.error(f"Error extracting ZIP: {str(e)}")
        return None, f"Failed to extract ZIP: {str(e)}"


def get_files_from_directory(directory: str, flatten: bool = True) -> List[Tuple[str, str]]:
    """
    Get all files from directory (recursively).

    Args:
        directory: Path to directory
        flatten: If True, flatten directory structure; if False, preserve relative paths

    Returns:
        List of (file_path, relative_filename) tuples
    """
    files = []

    for root, dirs, filenames in os.walk(directory):
        # Skip __MACOSX directory
        if '__MACOSX' in root:
            continue

        for filename in filenames:
            # Skip macOS hidden files
            if filename.startswith('._') or filename == '.DS_Store':
                continue

            full_path = os.path.join(root, filename)

            if flatten:
                # Use just the filename (flatten structure)
                relative_name = filename
            else:
                # Preserve directory structure
                relative_name = os.path.relpath(full_path, directory)

            files.append((full_path, relative_name))

    return files


def save_artifact_file(temp_path: str, filename: str, upload_base: str) -> str:
    """
    Move file from temp to permanent storage.

    Args:
        temp_path: Temporary file path
        filename: Original filename
        upload_base: Base upload directory (e.g., /app/uploads/artifacts)

    Returns:
        Permanent file path
    """
    safe_name = secure_filename(filename)

    # Create date-based subdirectories
    today = datetime.now().strftime('%Y/%m/%d')
    artifact_dir = os.path.join(upload_base, today)
    os.makedirs(artifact_dir, exist_ok=True)

    # Add timestamp to filename to ensure uniqueness
    timestamp = datetime.now().strftime('%H%M%S%f')  # Include microseconds for uniqueness
    final_name = f"{timestamp}_{safe_name}"
    final_path = os.path.join(artifact_dir, final_name)

    # Copy instead of move (temp dir will be cleaned up later)
    shutil.copy2(temp_path, final_path)

    return final_path


def create_artifact_record(
    conn,
    user_id: int,
    file_path: str,
    original_filename: str,
    file_hash: str,
    file_size: int,
    artifact_type: str,
    generation_method: str,
    programming_language: Optional[str],
    bulk_upload_id: int,
    mime_type: str = "application/octet-stream"
) -> Optional[int]:
    """
    Create artifact record in database.

    Returns:
        artifact_id if successful, None if failed
    """
    try:
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO evalify_schema.artifacts (
                    title,
                    description,
                    type,
                    file_path,
                    storage_type,
                    file_size,
                    file_hash,
                    programming_language,
                    generation_method,
                    uploaded_by,
                    bulk_upload_id,
                    mime_type,
                    created_at,
                    updated_at
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, NOW(), NOW())
                RETURNING id
            """, (
                original_filename,  # title
                f"Bulk uploaded from ZIP",  # description
                artifact_type,
                file_path,
                'filesystem',
                file_size,
                file_hash,
                programming_language,
                generation_method,
                user_id,
                bulk_upload_id,
                mime_type
            ))

            artifact_id = cur.fetchone()[0]
            conn.commit()

            logger.info(f"Created artifact {artifact_id}: {original_filename}")
            return artifact_id

    except Exception as e:
        conn.rollback()
        logger.error(f"Error creating artifact record for {original_filename}: {str(e)}")
        return None


def add_artifact_to_collection(conn, collection_id: int, artifact_id: int) -> bool:
    """Add artifact to collection."""
    try:
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO evalify_schema.collection_artifacts (collection_id, artifact_id, added_at)
                VALUES (%s, %s, NOW())
                ON CONFLICT (collection_id, artifact_id) DO NOTHING
            """, (collection_id, artifact_id))

            conn.commit()
            return True

    except Exception as e:
        conn.rollback()
        logger.error(f"Error adding artifact {artifact_id} to collection {collection_id}: {str(e)}")
        return False


def update_bulk_upload_status(
    conn,
    bulk_upload_id: int,
    status: str,
    successful_uploads: int,
    failed_uploads: int,
    error_log: List[Dict]
) -> bool:
    """Update bulk upload record status."""
    try:
        with conn.cursor() as cur:
            cur.execute("""
                UPDATE evalify_schema.bulk_uploads
                SET status = %s,
                    successful_uploads = %s,
                    failed_uploads = %s,
                    error_log = %s::jsonb,
                    completed_at = NOW()
                WHERE id = %s
            """, (status, successful_uploads, failed_uploads, psycopg2.extras.Json(error_log), bulk_upload_id))

            conn.commit()
            return True

    except Exception as e:
        conn.rollback()
        logger.error(f"Error updating bulk upload {bulk_upload_id}: {str(e)}")
        return False


def process_bulk_upload(
    conn,
    zip_path: str,
    zip_filename: str,
    user_id: int,
    collection_id: int,
    upload_base: str,
    default_artifact_type: str = 'source_code',
    default_generation_method: str = 'human',
    auto_detect_types: bool = True
) -> Dict:
    """
    Main function to process bulk upload.

    Args:
        conn: Database connection
        zip_path: Path to uploaded ZIP file
        zip_filename: Original ZIP filename
        user_id: User ID
        collection_id: Collection ID to add artifacts to
        upload_base: Base upload directory
        default_artifact_type: Default artifact type if not auto-detected
        default_generation_method: Default generation method
        auto_detect_types: Whether to auto-detect types from extensions

    Returns:
        Dictionary with upload results
    """
    error_log = []
    artifact_ids = []
    artifacts_data = []

    # Validate ZIP
    is_valid, error_msg, file_count = validate_zip_file(zip_path)
    if not is_valid:
        return {
            'success': False,
            'error': error_msg,
            'bulk_upload_id': None
        }

    # Create bulk_upload record
    try:
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO evalify_schema.bulk_uploads (
                    user_id, collection_id, zip_filename, total_files, status, created_at
                )
                VALUES (%s, %s, %s, %s, 'processing', NOW())
                RETURNING id
            """, (user_id, collection_id, zip_filename, file_count))

            bulk_upload_id = cur.fetchone()[0]
            conn.commit()

    except Exception as e:
        conn.rollback()
        return {
            'success': False,
            'error': f"Failed to create bulk upload record: {str(e)}",
            'bulk_upload_id': None
        }

    # Extract ZIP
    temp_dir, extract_error = extract_zip_to_temp(zip_path)
    if extract_error:
        update_bulk_upload_status(conn, bulk_upload_id, 'failed', 0, 0, [{'error': extract_error}])
        return {
            'success': False,
            'error': extract_error,
            'bulk_upload_id': bulk_upload_id
        }

    try:
        # Get all files from extracted directory
        files = get_files_from_directory(temp_dir, flatten=True)

        successful_uploads = 0
        failed_uploads = 0

        # Process each file
        for file_path, original_filename in files:
            try:
                # Skip if not allowed extension
                if not allowed_file(original_filename):
                    error_log.append({
                        'filename': original_filename,
                        'error': f"File type not allowed. Allowed: {', '.join(ALLOWED_EXTENSIONS)}"
                    })
                    failed_uploads += 1
                    continue

                # Get file info
                file_size = os.path.getsize(file_path)
                file_hash = get_file_hash(file_path)

                # Detect type and language
                if auto_detect_types:
                    artifact_type = detect_artifact_type(original_filename)
                    programming_language = detect_programming_language(original_filename)
                else:
                    artifact_type = default_artifact_type
                    programming_language = None

                # Detect mime type
                mime_type, _ = mimetypes.guess_type(original_filename)
                if not mime_type:
                    mime_type = 'application/octet-stream'

                # Save to permanent storage
                permanent_path = save_artifact_file(file_path, original_filename, upload_base)

                # Create database record
                artifact_id = create_artifact_record(
                    conn,
                    user_id,
                    permanent_path,
                    original_filename,
                    file_hash,
                    file_size,
                    artifact_type,
                    default_generation_method,
                    programming_language,
                    bulk_upload_id,
                    mime_type
                )

                if artifact_id:
                    # Add to collection
                    if add_artifact_to_collection(conn, collection_id, artifact_id):
                        artifact_ids.append(artifact_id)
                        artifacts_data.append({
                            'id': artifact_id,
                            'title': original_filename,
                            'type': artifact_type,
                            'file_size': file_size
                        })
                        successful_uploads += 1
                    else:
                        error_log.append({
                            'filename': original_filename,
                            'error': 'Failed to add to collection'
                        })
                        failed_uploads += 1
                else:
                    error_log.append({
                        'filename': original_filename,
                        'error': 'Failed to create artifact record'
                    })
                    failed_uploads += 1

            except Exception as e:
                error_log.append({
                    'filename': original_filename,
                    'error': str(e)
                })
                failed_uploads += 1
                logger.error(f"Error processing file {original_filename}: {str(e)}")

        # Update bulk upload status
        final_status = 'completed' if successful_uploads > 0 else 'failed'
        update_bulk_upload_status(
            conn,
            bulk_upload_id,
            final_status,
            successful_uploads,
            failed_uploads,
            error_log
        )

        return {
            'success': True,
            'bulk_upload_id': bulk_upload_id,
            'collection_id': collection_id,
            'total_files': file_count,
            'successful_uploads': successful_uploads,
            'failed_uploads': failed_uploads,
            'status': final_status,
            'artifacts': artifacts_data,
            'errors': error_log
        }

    finally:
        # Clean up temp directory
        try:
            shutil.rmtree(temp_dir)
            logger.info(f"Cleaned up temp directory: {temp_dir}")
        except Exception as e:
            logger.error(f"Error cleaning up temp directory {temp_dir}: {str(e)}")


def get_bulk_upload_status(conn, bulk_upload_id: int, user_id: int) -> Optional[Dict]:
    """
    Get status of a bulk upload operation.

    Returns:
        Dictionary with bulk upload details or None if not found
    """
    try:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT
                    id,
                    user_id,
                    collection_id,
                    zip_filename,
                    total_files,
                    successful_uploads,
                    failed_uploads,
                    status,
                    error_log,
                    created_at,
                    completed_at
                FROM evalify_schema.bulk_uploads
                WHERE id = %s AND user_id = %s
            """, (bulk_upload_id, user_id))

            row = cur.fetchone()
            if not row:
                return None

            return {
                'id': row[0],
                'user_id': row[1],
                'collection_id': row[2],
                'zip_filename': row[3],
                'total_files': row[4],
                'successful_uploads': row[5],
                'failed_uploads': row[6],
                'status': row[7],
                'error_log': row[8],
                'created_at': row[9].isoformat() if row[9] else None,
                'completed_at': row[10].isoformat() if row[10] else None
            }

    except Exception as e:
        logger.error(f"Error getting bulk upload status {bulk_upload_id}: {str(e)}")
        return None

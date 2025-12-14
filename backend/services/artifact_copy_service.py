"""
Artifact Copy Service

Provides deep-copy isolation for participant evaluations by creating physical
copies of artifacts. Each participant gets their own isolated copy per evaluation
to prevent cross-task and cross-participant contamination.

Key Features:
- Physical file copying with hash verification
- Per-evaluation isolation (same participant, different tasks = different copies)
- Per-participant isolation (different participants, same task = different copies)
- Idempotent operations (won't create duplicate copies)
- Permanent archival (copies never deleted)
"""

import os
import shutil
import hashlib
import logging
from pathlib import Path
from typing import Optional, Tuple, Dict

# Configure logging
logger = logging.getLogger(__name__)

# Upload base directory (Docker volume)
UPLOAD_BASE = "/app/uploads"


def copy_artifact_file(
    original_path: str,
    participant_id: int,
    evaluation_id: int,
    artifact_id: int
) -> Tuple[str, str]:
    """
    Creates a physical copy of an artifact file for a specific participant evaluation.

    Args:
        original_path: Full path to the original artifact file
        participant_id: ID of the participant
        evaluation_id: ID of the evaluation (unique per task + participant)
        artifact_id: ID of the original artifact

    Returns:
        Tuple of (new_file_path, file_hash)

    Raises:
        FileNotFoundError: If original file doesn't exist
        IOError: If file copy operation fails
    """
    logger.info(f"Copying artifact {artifact_id} for participant {participant_id}, evaluation {evaluation_id}")

    # Validate original file exists
    if not os.path.exists(original_path):
        raise FileNotFoundError(f"Original artifact file not found: {original_path}")

    # Create directory structure: /app/uploads/participants/{participant_id}/evaluations/{evaluation_id}/artifacts/
    dest_dir = Path(f"{UPLOAD_BASE}/participants/{participant_id}/evaluations/{evaluation_id}/artifacts")
    dest_dir.mkdir(parents=True, exist_ok=True)

    # Copy file with descriptive name: artifact_{id}_{original_filename}
    filename = Path(original_path).name
    dest_path = dest_dir / f"artifact_{artifact_id}_{filename}"

    # Perform the copy (preserves metadata)
    try:
        shutil.copy2(original_path, dest_path)
        logger.info(f"Successfully copied to: {dest_path}")
    except Exception as e:
        logger.error(f"Failed to copy artifact: {e}")
        raise IOError(f"Failed to copy artifact file: {e}")

    # Calculate SHA-256 hash for integrity verification
    try:
        with open(dest_path, 'rb') as f:
            file_hash = hashlib.sha256(f.read()).hexdigest()
        logger.debug(f"File hash calculated: {file_hash}")
    except Exception as e:
        logger.error(f"Failed to calculate file hash: {e}")
        # Don't fail the operation if hash fails
        file_hash = None

    return str(dest_path), file_hash


def create_participant_artifact_instance(
    conn,
    original_artifact_id: int,
    evaluation_id: int,
    participant_id: int,
    task_id: int,
    original_file_path: str
) -> Optional[Dict]:
    """
    Creates an isolated artifact copy for a participant's evaluation.

    This is the main entry point for artifact isolation. It:
    1. Checks if copy already exists (idempotent)
    2. Creates physical file copy
    3. Inserts database record
    4. Returns instance metadata

    Args:
        conn: Database connection object
        original_artifact_id: ID of the original artifact
        evaluation_id: ID of the evaluation
        participant_id: ID of the participant
        task_id: ID of the evaluation task
        original_file_path: Path to the original artifact file

    Returns:
        Dict with keys: id (instance ID), file_path (new file path)
        Returns None if operation fails
    """
    cursor = conn.cursor()

    try:
        # Check if instance already exists (idempotent operation)
        cursor.execute("""
            SELECT id, instance_file_path
            FROM evalify_schema.participant_artifact_instances
            WHERE evaluation_id = %s AND original_artifact_id = %s
        """, (evaluation_id, original_artifact_id))

        existing = cursor.fetchone()
        if existing:
            logger.info(f"Artifact instance already exists: {existing[0]}")
            return {"id": existing[0], "file_path": existing[1]}

        # Create physical copy
        new_path, file_hash = copy_artifact_file(
            original_file_path,
            participant_id,
            evaluation_id,
            original_artifact_id
        )

        # Insert instance record
        cursor.execute("""
            INSERT INTO evalify_schema.participant_artifact_instances
            (original_artifact_id, evaluation_id, participant_id, task_id,
             instance_file_path, instance_file_hash)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id
        """, (original_artifact_id, evaluation_id, participant_id, task_id, new_path, file_hash))

        instance_id = cursor.fetchone()[0]
        conn.commit()

        logger.info(f"Created artifact instance {instance_id} at {new_path}")
        return {"id": instance_id, "file_path": new_path}

    except Exception as e:
        logger.error(f"Failed to create artifact instance: {e}")
        conn.rollback()
        return None


def get_artifact_instance(
    conn,
    evaluation_id: int,
    original_artifact_id: int
) -> Optional[Dict]:
    """
    Retrieves an existing artifact instance.

    Args:
        conn: Database connection
        evaluation_id: Evaluation ID
        original_artifact_id: Original artifact ID

    Returns:
        Dict with instance metadata, or None if not found
    """
    cursor = conn.cursor()

    try:
        cursor.execute("""
            SELECT id, instance_file_path, instance_file_hash, created_at
            FROM evalify_schema.participant_artifact_instances
            WHERE evaluation_id = %s AND original_artifact_id = %s
        """, (evaluation_id, original_artifact_id))

        result = cursor.fetchone()
        if result:
            return {
                "id": result[0],
                "file_path": result[1],
                "file_hash": result[2],
                "created_at": result[3]
            }
        return None

    except Exception as e:
        logger.error(f"Failed to retrieve artifact instance: {e}")
        return None

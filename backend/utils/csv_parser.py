"""
CSV Parser for Bulk Task Creation
==================================
Parses CSV files that map artifacts to tasks for bulk task creation.

Author: Evalify Team
Created: 2025-11-18
Part of: Bulk Task Creation Feature
"""

import csv
import io
from typing import List, Dict, Tuple, Optional
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class CSVValidationError(Exception):
    """Raised when CSV validation fails"""
    pass


class CSVParser:
    """Parser for bulk task creation CSV files - Simplified format (artifact filenames only)"""

    # No required columns - CSV is just filenames separated by commas
    # Example: artifact1.cpp,artifact2.cpp
    # Or: artifact1.java,artifact2.java,artifact3.java (for three-way)
    # Or: artifact1.java,artifact2.java,artifact3.java,artifact4.java (for four-way)

    TASK_TYPE_ARTIFACT_REQUIREMENTS = {
        'side_by_side': {'min': 2, 'max': 2, 'columns': ['artifact_1', 'artifact_2']},
        'three_way': {'min': 3, 'max': 3, 'columns': ['artifact_1', 'artifact_2', 'artifact_3']},
        'four_way': {'min': 4, 'max': 4, 'columns': ['artifact_1', 'artifact_2', 'artifact_3', 'artifact_4']},
        'single_artifact': {'min': 1, 'max': 1, 'columns': ['artifact_1']},
        'sequential': {'min': 1, 'max': 4, 'columns': ['artifact_1']},  # At least 1, up to 4
        'comparative': {'min': 2, 'max': 4, 'columns': ['artifact_1', 'artifact_2']}  # At least 2, up to 4
    }

    def __init__(self, csv_content: str, task_type: str):
        """
        Initialize CSV parser.

        Args:
            csv_content: CSV file content as string
            task_type: Task type from template (side_by_side, three_way, etc.)
        """
        self.csv_content = csv_content
        self.task_type = task_type
        self.rows: List[Dict[str, str]] = []
        self.errors: List[Dict[str, str]] = []
        self.warnings: List[Dict[str, str]] = []

    def parse(self) -> Tuple[bool, List[Dict[str, str]], List[str]]:
        """
        Parse and validate CSV content.

        Returns:
            Tuple of (success, parsed_rows, error_messages)
        """
        try:
            # Parse CSV
            self._parse_csv()

            # Validate structure
            self._validate_structure()

            # Validate artifact counts
            self._validate_artifact_counts()

            # Check for duplicates
            self._check_duplicates()

            if self.errors:
                error_messages = [f"Row {e['row']}: {e['error']}" for e in self.errors]
                return False, [], error_messages

            return True, self.rows, []

        except Exception as e:
            logger.error(f"CSV parsing error: {str(e)}")
            return False, [], [f"CSV parsing failed: {str(e)}"]

    def _parse_csv(self):
        """Parse CSV content into rows - Simplified format (no headers, just filenames)"""
        try:
            csv_file = io.StringIO(self.csv_content)
            reader = csv.reader(csv_file)

            # Parse rows - each row is just artifact filenames
            for row_num, row in enumerate(reader, start=1):
                if not row or all(not cell.strip() for cell in row):
                    # Skip empty rows
                    continue

                # Clean up filenames
                artifacts = [cell.strip() for cell in row if cell.strip()]

                if not artifacts:
                    continue

                # Convert to normalized format
                normalized_row = {
                    '_row_number': row_num
                }

                # Map artifacts to artifact_1, artifact_2, artifact_3, artifact_4
                for i, artifact in enumerate(artifacts[:4], start=1):
                    normalized_row[f'artifact_{i}'] = artifact

                self.rows.append(normalized_row)

            if len(self.rows) == 0:
                raise CSVValidationError("CSV has no data rows")

            if len(self.rows) > 1000:
                raise CSVValidationError("CSV has too many rows (maximum 1000)")

            logger.info(f"Parsed {len(self.rows)} rows from CSV")

        except csv.Error as e:
            raise CSVValidationError(f"Invalid CSV format: {str(e)}")

    def _validate_structure(self):
        """Validate CSV structure"""
        for row in self.rows:
            row_num = row['_row_number']

            # Check artifact_1 is not empty
            if not row.get('artifact_1', '').strip():
                self.errors.append({
                    'row': row_num,
                    'error': 'At least one artifact is required'
                })

    def _validate_artifact_counts(self):
        """Validate artifact counts match task type requirements"""
        requirements = self.TASK_TYPE_ARTIFACT_REQUIREMENTS.get(self.task_type)

        if not requirements:
            logger.warning(f"Unknown task type: {self.task_type}, skipping artifact count validation")
            return

        for row in self.rows:
            row_num = row['_row_number']

            # Count non-empty artifacts
            artifacts = []
            for i in range(1, 5):  # artifact_1, artifact_2, artifact_3, artifact_4
                artifact = row.get(f'artifact_{i}', '').strip()
                if artifact:
                    artifacts.append(artifact)

            artifact_count = len(artifacts)

            # Check min/max requirements
            if artifact_count < requirements['min']:
                self.errors.append({
                    'row': row_num,
                    'error': f"Task type '{self.task_type}' requires at least {requirements['min']} artifact(s), found {artifact_count}"
                })

            if artifact_count > requirements['max']:
                self.errors.append({
                    'row': row_num,
                    'error': f"Task type '{self.task_type}' allows maximum {requirements['max']} artifact(s), found {artifact_count}"
                })

            # Check for exact requirement (for side_by_side and three_way)
            if requirements['min'] == requirements['max'] and artifact_count != requirements['min']:
                self.errors.append({
                    'row': row_num,
                    'error': f"Task type '{self.task_type}' requires exactly {requirements['min']} artifact(s), found {artifact_count}"
                })

    def _check_duplicates(self):
        """Check for duplicate artifact references within same row"""
        for row in self.rows:
            row_num = row['_row_number']

            artifacts = []
            for i in range(1, 5):  # artifact_1 through artifact_4
                artifact = row.get(f'artifact_{i}', '').strip()
                if artifact:
                    if artifact in artifacts:
                        self.errors.append({
                            'row': row_num,
                            'error': f"Duplicate artifact reference: '{artifact}'"
                        })
                    artifacts.append(artifact)

    def get_unique_artifacts(self) -> List[str]:
        """Get list of unique artifact filenames referenced in CSV"""
        artifacts = set()

        for row in self.rows:
            for i in range(1, 5):  # artifact_1 through artifact_4
                artifact = row.get(f'artifact_{i}', '').strip()
                if artifact:
                    artifacts.add(artifact)

        return sorted(list(artifacts))

    def validate_against_zip(self, zip_filenames: List[str]) -> Tuple[bool, List[str]]:
        """
        Validate that all CSV-referenced artifacts exist in ZIP.

        Args:
            zip_filenames: List of filenames in the uploaded ZIP

        Returns:
            Tuple of (all_valid, missing_files)
        """
        csv_artifacts = set(self.get_unique_artifacts())
        zip_artifacts = set(zip_filenames)

        missing = csv_artifacts - zip_artifacts

        if missing:
            error_messages = [f"Artifact '{f}' referenced in CSV but not found in ZIP" for f in sorted(missing)]
            return False, error_messages

        return True, []

    def get_summary(self) -> Dict:
        """Get summary of parsed CSV"""
        return {
            'total_rows': len(self.rows),
            'unique_artifacts': len(self.get_unique_artifacts()),
            'errors': len(self.errors),
            'warnings': len(self.warnings),
            'task_type': self.task_type,
            'artifact_requirements': self.TASK_TYPE_ARTIFACT_REQUIREMENTS.get(self.task_type, {})
        }


def parse_csv_file(csv_content: str, task_type: str) -> Tuple[bool, List[Dict], List[str], Dict]:
    """
    Convenience function to parse CSV file.

    Args:
        csv_content: CSV file content as string
        task_type: Task type from template

    Returns:
        Tuple of (success, rows, errors, summary)
    """
    parser = CSVParser(csv_content, task_type)
    success, rows, errors = parser.parse()
    summary = parser.get_summary()

    return success, rows, errors, summary

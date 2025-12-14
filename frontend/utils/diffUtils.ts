/**
 * Diff Utilities for Code Comparison
 * Provides line-by-line diff highlighting for code edits
 */

export type DiffLineType = 'unchanged' | 'added' | 'removed';

export interface DiffLine {
  type: DiffLineType;
  content: string;
  lineNumber?: number;
  originalLineNumber?: number;
  newLineNumber?: number;
}

export interface DiffResult {
  originalLines: DiffLine[];
  editedLines: DiffLine[];
  unifiedDiff: DiffLine[];
  stats: {
    added: number;
    removed: number;
    unchanged: number;
  };
}

/**
 * Simple Longest Common Subsequence (LCS) based diff algorithm
 * Returns arrays of diff lines for both original and edited content
 */
export function computeDiff(original: string, edited: string): DiffResult {
  const originalLines = original.split('\n');
  const editedLines = edited.split('\n');
  
  // Compute LCS matrix
  const m = originalLines.length;
  const n = editedLines.length;
  
  // Dynamic programming table for LCS
  const dp: number[][] = Array(m + 1).fill(null).map(() => Array(n + 1).fill(0));
  
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (originalLines[i - 1] === editedLines[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }
  
  // Backtrack to find the diff
  const originalDiff: DiffLine[] = [];
  const editedDiff: DiffLine[] = [];
  const unifiedDiff: DiffLine[] = [];
  
  let i = m;
  let j = n;
  const tempOriginal: DiffLine[] = [];
  const tempEdited: DiffLine[] = [];
  const tempUnified: DiffLine[] = [];
  
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && originalLines[i - 1] === editedLines[j - 1]) {
      // Lines are the same
      tempOriginal.unshift({
        type: 'unchanged',
        content: originalLines[i - 1],
        originalLineNumber: i,
        newLineNumber: j
      });
      tempEdited.unshift({
        type: 'unchanged',
        content: editedLines[j - 1],
        originalLineNumber: i,
        newLineNumber: j
      });
      tempUnified.unshift({
        type: 'unchanged',
        content: originalLines[i - 1],
        originalLineNumber: i,
        newLineNumber: j
      });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      // Line was added
      tempEdited.unshift({
        type: 'added',
        content: editedLines[j - 1],
        newLineNumber: j
      });
      tempUnified.unshift({
        type: 'added',
        content: editedLines[j - 1],
        newLineNumber: j
      });
      j--;
    } else {
      // Line was removed
      tempOriginal.unshift({
        type: 'removed',
        content: originalLines[i - 1],
        originalLineNumber: i
      });
      tempUnified.unshift({
        type: 'removed',
        content: originalLines[i - 1],
        originalLineNumber: i
      });
      i--;
    }
  }
  
  // Build final arrays with proper line numbers
  let origLineNum = 1;
  let newLineNum = 1;
  
  for (const line of tempUnified) {
    if (line.type === 'unchanged') {
      originalDiff.push({ ...line, lineNumber: origLineNum });
      editedDiff.push({ ...line, lineNumber: newLineNum });
      origLineNum++;
      newLineNum++;
    } else if (line.type === 'removed') {
      originalDiff.push({ ...line, lineNumber: origLineNum });
      origLineNum++;
    } else if (line.type === 'added') {
      editedDiff.push({ ...line, lineNumber: newLineNum });
      newLineNum++;
    }
    unifiedDiff.push(line);
  }
  
  // Calculate stats
  const stats = {
    added: unifiedDiff.filter(l => l.type === 'added').length,
    removed: unifiedDiff.filter(l => l.type === 'removed').length,
    unchanged: unifiedDiff.filter(l => l.type === 'unchanged').length
  };
  
  return {
    originalLines: originalDiff,
    editedLines: editedDiff,
    unifiedDiff,
    stats
  };
}

/**
 * Get background color for diff line type
 */
export function getDiffLineBackground(type: DiffLineType, isDark: boolean = true): string {
  switch (type) {
    case 'added':
      return isDark ? 'rgba(34, 197, 94, 0.2)' : 'rgba(34, 197, 94, 0.15)';
    case 'removed':
      return isDark ? 'rgba(239, 68, 68, 0.2)' : 'rgba(239, 68, 68, 0.15)';
    default:
      return 'transparent';
  }
}

/**
 * Get text color for diff line type
 */
export function getDiffLineColor(type: DiffLineType): string {
  switch (type) {
    case 'added':
      return '#22c55e';  // green-500
    case 'removed':
      return '#ef4444';  // red-500
    default:
      return 'inherit';
  }
}

/**
 * Get prefix symbol for diff line
 */
export function getDiffLinePrefix(type: DiffLineType): string {
  switch (type) {
    case 'added':
      return '+';
    case 'removed':
      return '-';
    default:
      return ' ';
  }
}

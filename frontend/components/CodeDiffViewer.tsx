/**
 * CodeDiffViewer Component
 * Displays side-by-side or unified diff view for code changes
 * Shows removed lines in red, added lines in green
 */

import React, { useMemo, useState } from 'react';
import { computeDiff, getDiffLineBackground, getDiffLinePrefix, DiffLine } from '../utils/diffUtils';

interface CodeDiffViewerProps {
  originalContent: string;
  editedContent: string;
  filename?: string;
  showLineNumbers?: boolean;
  maxHeight?: number | string;
  viewMode?: 'side-by-side' | 'unified';
}

export default function CodeDiffViewer({
  originalContent,
  editedContent,
  filename,
  showLineNumbers = true,
  maxHeight = 500,
  viewMode: initialViewMode = 'side-by-side'
}: CodeDiffViewerProps) {
  const [viewMode, setViewMode] = useState<'side-by-side' | 'unified'>(initialViewMode);
  
  const diff = useMemo(() => {
    return computeDiff(originalContent || '', editedContent || '');
  }, [originalContent, editedContent]);

  const renderLineNumber = (num?: number) => (
    <span style={{
      width: 45,
      minWidth: 45,
      padding: '2px 8px',
      textAlign: 'right',
      color: 'var(--muted)',
      borderRight: '1px solid var(--border)',
      userSelect: 'none',
      flexShrink: 0,
      fontSize: 12,
      fontFamily: 'Monaco, Menlo, "Courier New", monospace'
    }}>
      {num || ''}
    </span>
  );

  const renderDiffLine = (line: DiffLine, showPrefix: boolean = false) => (
    <div
      key={`${line.type}-${line.lineNumber || line.originalLineNumber || line.newLineNumber}-${line.content.slice(0, 20)}`}
      style={{
        display: 'flex',
        background: getDiffLineBackground(line.type),
        minHeight: 22,
        borderLeft: line.type === 'added' 
          ? '3px solid #22c55e' 
          : line.type === 'removed' 
            ? '3px solid #ef4444' 
            : '3px solid transparent'
      }}
    >
      {showLineNumbers && renderLineNumber(line.lineNumber || line.originalLineNumber || line.newLineNumber)}
      {showPrefix && (
        <span style={{
          width: 20,
          minWidth: 20,
          padding: '2px 4px',
          textAlign: 'center',
          fontWeight: 700,
          color: line.type === 'added' ? '#22c55e' : line.type === 'removed' ? '#ef4444' : 'var(--muted)',
          fontFamily: 'Monaco, Menlo, "Courier New", monospace',
          fontSize: 12
        }}>
          {getDiffLinePrefix(line.type)}
        </span>
      )}
      <pre style={{
        margin: 0,
        padding: '2px 12px',
        flex: 1,
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        fontSize: 13,
        fontFamily: 'Monaco, Menlo, "Courier New", monospace',
        lineHeight: 1.5,
        color: line.type === 'added' ? '#22c55e' : line.type === 'removed' ? '#ef4444' : 'var(--code-text)'
      }}>
        {line.content || ' '}
      </pre>
    </div>
  );

  // For side-by-side, we need to align lines properly
  const renderSideBySide = () => {
    // Create aligned pairs of lines
    const alignedLines: { original: DiffLine | null; edited: DiffLine | null }[] = [];
    
    let origIdx = 0;
    let editIdx = 0;
    
    // Process unified diff to create aligned pairs
    for (const line of diff.unifiedDiff) {
      if (line.type === 'unchanged') {
        alignedLines.push({
          original: diff.originalLines[origIdx] || null,
          edited: diff.editedLines[editIdx] || null
        });
        origIdx++;
        editIdx++;
      } else if (line.type === 'removed') {
        alignedLines.push({
          original: { ...line, lineNumber: line.originalLineNumber },
          edited: null
        });
      } else if (line.type === 'added') {
        alignedLines.push({
          original: null,
          edited: { ...line, lineNumber: line.newLineNumber }
        });
      }
    }

    return (
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: 0
      }}>
        {/* Original Code */}
        <div style={{
          background: 'var(--code-bg)',
          borderRight: '2px solid var(--border)',
          overflow: 'hidden'
        }}>
          <div style={{
            padding: '10px 14px',
            background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.15) 0%, rgba(220, 38, 38, 0.15) 100%)',
            borderBottom: '1px solid var(--border)',
            fontSize: 13,
            fontWeight: 600,
            color: '#ef4444',
            display: 'flex',
            alignItems: 'center',
            gap: 8
          }}>
            <span>📝</span> Original
            <span style={{
              marginLeft: 'auto',
              padding: '2px 8px',
              background: 'rgba(239, 68, 68, 0.2)',
              borderRadius: 4,
              fontSize: 11
            }}>
              -{diff.stats.removed} lines
            </span>
          </div>
          <div style={{ maxHeight, overflow: 'auto' }}>
            {alignedLines.map((pair, idx) => (
              <div key={`orig-${idx}`}>
                {pair.original ? (
                  renderDiffLine(pair.original)
                ) : (
                  <div style={{
                    display: 'flex',
                    background: 'rgba(0,0,0,0.1)',
                    minHeight: 22
                  }}>
                    {showLineNumbers && renderLineNumber()}
                    <pre style={{
                      margin: 0,
                      padding: '2px 12px',
                      flex: 1,
                      fontSize: 13,
                      fontFamily: 'Monaco, Menlo, "Courier New", monospace'
                    }}>
                      {' '}
                    </pre>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Edited Code */}
        <div style={{
          background: 'var(--code-bg)',
          overflow: 'hidden'
        }}>
          <div style={{
            padding: '10px 14px',
            background: 'linear-gradient(135deg, rgba(34, 197, 94, 0.15) 0%, rgba(22, 163, 74, 0.15) 100%)',
            borderBottom: '1px solid var(--border)',
            fontSize: 13,
            fontWeight: 600,
            color: '#22c55e',
            display: 'flex',
            alignItems: 'center',
            gap: 8
          }}>
            <span>✏️</span> Edited
            <span style={{
              marginLeft: 'auto',
              padding: '2px 8px',
              background: 'rgba(34, 197, 94, 0.2)',
              borderRadius: 4,
              fontSize: 11
            }}>
              +{diff.stats.added} lines
            </span>
          </div>
          <div style={{ maxHeight, overflow: 'auto' }}>
            {alignedLines.map((pair, idx) => (
              <div key={`edit-${idx}`}>
                {pair.edited ? (
                  renderDiffLine(pair.edited)
                ) : (
                  <div style={{
                    display: 'flex',
                    background: 'rgba(0,0,0,0.1)',
                    minHeight: 22
                  }}>
                    {showLineNumbers && renderLineNumber()}
                    <pre style={{
                      margin: 0,
                      padding: '2px 12px',
                      flex: 1,
                      fontSize: 13,
                      fontFamily: 'Monaco, Menlo, "Courier New", monospace'
                    }}>
                      {' '}
                    </pre>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const renderUnified = () => (
    <div style={{
      background: 'var(--code-bg)',
      overflow: 'hidden'
    }}>
      <div style={{
        padding: '10px 14px',
        background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.15) 0%, rgba(59, 130, 246, 0.15) 100%)',
        borderBottom: '1px solid var(--border)',
        fontSize: 13,
        fontWeight: 600,
        color: 'var(--primary)',
        display: 'flex',
        alignItems: 'center',
        gap: 8
      }}>
        <span>📊</span> Unified Diff
        <span style={{
          marginLeft: 'auto',
          display: 'flex',
          gap: 8
        }}>
          <span style={{
            padding: '2px 8px',
            background: 'rgba(34, 197, 94, 0.2)',
            borderRadius: 4,
            fontSize: 11,
            color: '#22c55e'
          }}>
            +{diff.stats.added}
          </span>
          <span style={{
            padding: '2px 8px',
            background: 'rgba(239, 68, 68, 0.2)',
            borderRadius: 4,
            fontSize: 11,
            color: '#ef4444'
          }}>
            -{diff.stats.removed}
          </span>
        </span>
      </div>
      <div style={{ maxHeight, overflow: 'auto' }}>
        {diff.unifiedDiff.map((line, idx) => (
          <div key={idx}>
            {renderDiffLine(line, true)}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div style={{
      borderRadius: 12,
      overflow: 'hidden',
      border: '1px solid var(--border)',
      boxShadow: '0 4px 16px rgba(0,0,0,0.15)'
    }}>
      {/* Header with view mode toggle */}
      {filename && (
        <div style={{
          padding: '12px 16px',
          background: 'var(--panel-bg)',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontWeight: 600,
            fontSize: 14
          }}>
            <span>📄</span>
            {filename}
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              onClick={() => setViewMode('side-by-side')}
              style={{
                padding: '6px 12px',
                background: viewMode === 'side-by-side' ? 'var(--primary)' : 'var(--bg)',
                color: viewMode === 'side-by-side' ? 'white' : 'var(--text)',
                border: '1px solid var(--border)',
                borderRadius: '6px 0 0 6px',
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 500
              }}
            >
              Side by Side
            </button>
            <button
              onClick={() => setViewMode('unified')}
              style={{
                padding: '6px 12px',
                background: viewMode === 'unified' ? 'var(--primary)' : 'var(--bg)',
                color: viewMode === 'unified' ? 'white' : 'var(--text)',
                border: '1px solid var(--border)',
                borderRadius: '0 6px 6px 0',
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 500
              }}
            >
              Unified
            </button>
          </div>
        </div>
      )}

      {/* Diff content */}
      {viewMode === 'side-by-side' ? renderSideBySide() : renderUnified()}
    </div>
  );
}

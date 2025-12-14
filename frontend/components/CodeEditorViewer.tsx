"use client";

import React, { useState, useEffect } from 'react';
import Editor, { OnMount } from '@monaco-editor/react';

interface CodeEditorViewerProps {
  artifactId: number;
  initialLanguage?: string;
  readOnly?: boolean;
  className?: string;
}

const CodeEditorViewer: React.FC<CodeEditorViewerProps> = ({
  artifactId,
  initialLanguage = 'python',
  readOnly = false,
  className,
}) => {
  const [code, setCode] = useState<string>("");
  const [originalCode, setOriginalCode] = useState<string>("");
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [editorRef, setEditorRef] = useState<any>(null);

  const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

  // Fetch content
  useEffect(() => {
    const fetchContent = async () => {
      try {
        setIsLoading(true);
        const token = typeof window !== "undefined" ? localStorage.getItem("userId") || "" : "";
        
        const res = await fetch(`${API_BASE}/api/artifacts/${artifactId}/content`, {
           headers: token ? { 'X-User-Id': token } : undefined,
        });

        if (!res.ok) {
            console.error("Failed to fetch content");
            return;
        }

        const text = await res.text();
        setCode(text);
        setOriginalCode(text);
        setIsDirty(false);
      } catch (err) {
        console.error("Error fetching content:", err);
      } finally {
        setIsLoading(false);
      }
    };

    if (artifactId) {
      fetchContent();
    }
  }, [artifactId, API_BASE]);

  const handleEditorDidMount: OnMount = (editor) => {
    setEditorRef(editor);
  };

  const handleChange = (value: string | undefined) => {
    const newValue = value || "";
    setCode(newValue);
    setIsDirty(newValue !== originalCode);
  };

  const handleSave = async () => {
    if (!isDirty) return;

    try {
      setIsSaving(true);
      const token = typeof window !== "undefined" ? localStorage.getItem("userId") || "" : "";
      
      const res = await fetch(`${API_BASE}/api/artifacts/${artifactId}/content`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'text/plain',
          ...(token ? { 'X-User-Id': token } : {}),
        },
        body: code,
      });

      if (!res.ok) {
        alert("Failed to save changes");
        return;
      }

      setOriginalCode(code);
      setIsDirty(false);
    } catch (err) {
      console.error("Error saving content:", err);
      alert("Error saving content");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div 
      className={`code-editor-viewer ${className || ''}`}
      style={{ display: 'flex', flexDirection: 'column', height: '600px', border: '1px solid var(--border)' }}
    >
      {/* Toolbar */}
      <div style={{ 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'space-between', 
        padding: '8px 12px', 
        background: 'var(--hover-bg)', 
        borderBottom: '1px solid var(--border)',
        flexShrink: 0
      }}>
        <span style={{ fontSize: '14px', color: 'var(--muted)', fontWeight: 500 }}>
          {isLoading ? "Loading..." : (isDirty ? "Unsaved changes" : "All changes saved")}
        </span>
        {!readOnly && (
            <button
              onClick={handleSave}
              disabled={!isDirty || isSaving}
              style={{
                padding: '6px 16px',
                fontSize: '14px',
                color: 'white',
                borderRadius: '4px',
                border: 'none',
                cursor: isDirty && !isSaving ? 'pointer' : 'not-allowed',
                backgroundColor: isDirty && !isSaving ? 'var(--primary-dark)' : 'var(--muted)',
                transition: 'background-color 0.2s'
              }}
            >
              {isSaving ? "Saving..." : "Save"}
            </button>
        )}
      </div>

      {/* Editor */}
      <div style={{ flex: 1, position: 'relative', minHeight: 0 }}>
        {isLoading ? (
            <div style={{ 
                position: 'absolute', 
                inset: 0, 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center', 
                background: 'var(--bg)',
                color: 'var(--muted)'
            }}>
                Loading content...
            </div>
        ) : (
            <Editor
              height="100%"
              defaultLanguage={initialLanguage}
              value={code}
              onChange={handleChange}
              onMount={handleEditorDidMount}
              options={{
                readOnly: readOnly,
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                fontSize: 14,
                automaticLayout: true,
              }}
            />
        )}
      </div>
    </div>
  );
};

export default CodeEditorViewer;

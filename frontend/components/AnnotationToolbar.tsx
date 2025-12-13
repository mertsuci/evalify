import React from "react";

type Tool = "select" | "pen" | "rect" | "highlight" | "comment" | "eraser";

interface Props {
  tool: Tool;
  setTool: (t: Tool) => void;
  color: string;
  setColor: (c: string) => void;
  lineWidth: number;
  setLineWidth: (n: number) => void;
  undo: () => void;
  redo: () => void;
  // new props
  selectedId?: number | string | null;
  onDeleteSelected?: () => void;
}

const AnnotationToolbar: React.FC<Props> = ({ tool, setTool, color, setColor, lineWidth, setLineWidth, undo, redo, selectedId, onDeleteSelected }) => {
  return (
    <div style={{
      background: "var(--panel-bg)",
      borderRadius: 8,
      boxShadow: "0 6px 18px rgba(0,0,0,0.12)",
      padding: 8,
      display: "flex",
      gap: 8,
      alignItems: "center",
      minWidth: 220,
      border: "1px solid var(--border)"
    }}>
      <div style={{ display: "flex", gap: 6 }}>
        <button 
          onClick={() => setTool("select")} 
          title="Select Annotations (Click on annotations to select them)"
          style={{ 
            padding: 6, 
            background: tool === "select" ? "var(--hover-bg)" : "transparent",
            cursor: tool === "select" ? "pointer" : "default",
            color: "var(--text)"
          }}
        >
          Select
        </button>
        <button onClick={() => setTool("pen")} title="Pen" style={{ padding: 6, background: tool === "pen" ? "var(--hover-bg)" : "transparent" }}>✍️</button>
        <button onClick={() => setTool("rect")} title="Rectangle" style={{ padding: 6, background: tool === "rect" ? "var(--hover-bg)" : "transparent" }}>▭</button>
        <button onClick={() => setTool("highlight")} title="Highlight" style={{ padding: 6, background: tool === "highlight" ? "var(--hover-bg)" : "transparent" }}>🖍️</button>
        <button onClick={() => setTool("comment")} title="Comment" style={{ padding: 6, background: tool === "comment" ? "var(--hover-bg)" : "transparent" }}>📌</button>
        <button onClick={() => setTool("eraser")} title="Eraser" style={{ padding: 6, background: tool === "eraser" ? "var(--hover-bg)" : "transparent" }}>🧽</button>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 8, marginLeft: 8 }}>
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
        <select value={lineWidth} onChange={(e) => setLineWidth(parseInt(e.target.value))}>
          <option value={1}>1px</option>
          <option value={2}>2px</option>
          <option value={3}>3px</option>
          <option value={4}>4px</option>
          <option value={6}>6px</option>
        </select>
        <button onClick={undo} title="Undo">↶</button>
        <button onClick={redo} title="Redo">↷</button>

        {/* Delete selected — only shown in select mode and when an annotation is selected */}
        {tool === "select" && selectedId ? (
          <button onClick={() => onDeleteSelected && onDeleteSelected()} title="Delete selected" style={{ marginLeft: 6, background: "var(--danger)", color: "white", padding: "6px 8px", borderRadius: 4 }}>
            Delete
          </button>
        ) : null}
      </div>
    </div>
  );
};

export default AnnotationToolbar;
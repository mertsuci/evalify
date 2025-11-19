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
}

const AnnotationToolbar: React.FC<Props> = ({ tool, setTool, color, setColor, lineWidth, setLineWidth, undo, redo }) => {
  return (
    <div style={{
      background: "#fff",
      borderRadius: 8,
      boxShadow: "0 6px 18px rgba(0,0,0,0.12)",
      padding: 8,
      display: "flex",
      gap: 8,
      alignItems: "center",
      minWidth: 220
    }}>
      <div style={{ display: "flex", gap: 6 }}>
        <button onClick={() => setTool("select")} title="Select" style={{ padding: 6, background: tool === "select" ? "#efefef" : "transparent" }}>Select</button>
        <button onClick={() => setTool("pen")} title="Pen" style={{ padding: 6, background: tool === "pen" ? "#efefef" : "transparent" }}>✍️</button>
        <button onClick={() => setTool("rect")} title="Rectangle" style={{ padding: 6, background: tool === "rect" ? "#efefef" : "transparent" }}>▭</button>
        <button onClick={() => setTool("highlight")} title="Highlight" style={{ padding: 6, background: tool === "highlight" ? "#efefef" : "transparent" }}>🖍️</button>
        <button onClick={() => setTool("comment")} title="Comment" style={{ padding: 6, background: tool === "comment" ? "#efefef" : "transparent" }}>📌</button>
        <button onClick={() => setTool("eraser")} title="Eraser" style={{ padding: 6, background: tool === "eraser" ? "#efefef" : "transparent" }}>🧽</button>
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
      </div>
    </div>
  );
};

export default AnnotationToolbar;
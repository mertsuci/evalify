"use client";

// PdfAnnotationViewer.tsx
// A React component to display a PDF document with annotation capabilities.
// Uses pdfjs-dist for PDF rendering and react-konva for canvas-based annotations.

import React, { useEffect, useRef, useState, useCallback } from "react";
import * as pdfjsLib from "pdfjs-dist/build/pdf"; // modern PDF.js entrypoint
import AnnotationToolbar from "./AnnotationToolbar";

type Tool = "select" | "pen" | "rect" | "highlight" | "comment" | "eraser";

interface PdfAnnotationViewerProps {
  artifactId: number;
  fileUrl: string; // blob URL or public URL to PDF
  initialPage?: number;
  className?: string;
  evaluationId?: number;
}

interface StoredAnnotation {
  id: number | string;
  artifact_id: number;
  user_id?: number | null;
  page_number: number;
  type: string;
  data: any;
  created_at?: string;
  updated_at?: string;
  [key: string]: any;
}

const PdfAnnotationViewer: React.FC<PdfAnnotationViewerProps> = ({
  artifactId,
  fileUrl,
  initialPage = 1,
  className,
  evaluationId,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageNum, setPageNum] = useState(initialPage);
  const [pageViewport, setPageViewport] = useState<pdfjsLib.PageViewport | null>(null);
  const [annotations, setAnnotations] = useState<StoredAnnotation[]>([]);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState("#ffea00");
  const [lineWidth, setLineWidth] = useState(2);
  const [drawingPoints, setDrawingPoints] = useState<number[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [stageSize, setStageSize] = useState({ width: 800, height: 1000 });
  const [undoStack, setUndoStack] = useState<any[]>([]);
  const [redoStack, setRedoStack] = useState<any[]>([]);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<number | string | null>(null);

  // react-konva module (loaded dynamically on client only)
  const [KonvaModule, setKonvaModule] = useState<any | null>(null);

  const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

  // Configure PDF.js worker (served from /public/pdf.worker.min.js, copied in Dockerfile)
  useEffect(() => {
    if (typeof window === "undefined") return;
    (pdfjsLib as any).GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js";
  }, []);

  // Dynamically load react-konva on client only
  useEffect(() => {
    if (typeof window === "undefined") return;

    let mounted = true;
    import("react-konva")
      .then((mod) => {
        if (mounted) setKonvaModule(mod);
      })
      .catch((err) => {
        console.error("Failed to load react-konva", err);
      });

    return () => {
      mounted = false;
    };
  }, []);

  // Load PDF document
  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const loadingTask = pdfjsLib.getDocument({ url: fileUrl });
        const doc = await loadingTask.promise;
        if (cancelled) return;
        setPdfDoc(doc);
      } catch (err) {
        console.error("PDF load error", err);
      }
    }

    if (fileUrl) {
      load();
    }

    return () => {
      cancelled = true;
    };
  }, [fileUrl]);

  // Render selected page to canvas and text layer
  const renderPage = useCallback(
    async (num: number) => {
      if (!pdfDoc || !canvasRef.current) return;

      try {
        const page = await pdfDoc.getPage(num);
        const scale = 1.5; // base zoom
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;

        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        setStageSize({ width: canvas.width, height: canvas.height });
        setPageViewport(viewport);

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const renderCtx = { canvasContext: ctx, viewport };
        await page.render(renderCtx).promise;

        // text layer (selectable text)
        if (textLayerRef.current) {
          const textContent = await page.getTextContent();
          const textLayerEl = textLayerRef.current;
          textLayerEl.innerHTML = "";

          textContent.items.forEach((item: any) => {
            const span = document.createElement("span");
            const transform = (pdfjsLib as any).Util.transform(viewport.transform, item.transform);
            const fontHeight = Math.hypot(transform[2], transform[3]);
            span.textContent = item.str;
            span.style.position = "absolute";
            span.style.left = `${transform[4]}px`;
            span.style.top = `${transform[5] - fontHeight}px`;
            span.style.fontSize = `${fontHeight}px`;
            span.style.whiteSpace = "pre";
            textLayerEl.appendChild(span);
          });

          textLayerEl.style.width = `${canvas.width}px`;
          textLayerEl.style.height = `${canvas.height}px`;
          textLayerEl.style.position = "absolute";
          textLayerEl.style.left = "0";
          textLayerEl.style.top = "0";
          textLayerEl.style.pointerEvents = "none"; // Konva handles mouse input
        }

        // load annotations for this page
        await fetchAnnotations(num);
      } catch (err) {
        console.error("renderPage error", err);
      }
    },
    [pdfDoc]
  );

  // Re-render when pdf or page changes
  useEffect(() => {
    if (pdfDoc) renderPage(pageNum);
  }, [pdfDoc, pageNum, renderPage]);

  // Fetch annotations from backend for a page
  const fetchAnnotations = async (page: number) => {
    if (!evaluationId) {
      setAnnotations([]);
      return;
    }
    try {
      const token =
        typeof window !== "undefined" ? localStorage.getItem("authToken") || "" : "";
      const res = await fetch(
        `${API_BASE}/api/evaluations/${evaluationId}/annotations/`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        }
      );
      if (!res.ok) {
        console.warn("Failed to fetch annotations", await res.text());
        setAnnotations([]);
        return;
      }
      const allAnnotations = await res.json();
      // Filter by artifactId and parse data
      const filtered = allAnnotations
        .filter((a: any) => a.artifact_id === artifactId)
        .map((a: any) => {
          let parsedData = {};
          try {
            parsedData = JSON.parse(a.annotation_text);
          } catch (e) {
            // If not JSON, maybe it's a plain text comment
            parsedData = { text: a.annotation_text };
          }
          return {
            ...a,
            type: a.annotation_type,
            data: parsedData,
            page_number: a.line_number || 1 // Use line_number to store page number if needed, or add a column
          };
        })
        .filter((a: any) => a.page_number === page); // Filter by page

      setAnnotations(filtered);
    } catch (err) {
      console.error("fetchAnnotations error", err);
      setAnnotations([]);
    }
  };

  // Convert saved annotation (normalized coords) to absolute for rendering
  const toAbsolute = (ann: StoredAnnotation) => {
    if (!pageViewport) return null;
    const w = pageViewport.width;
    const h = pageViewport.height;
    const d = ann.data || {};

    if (ann.type === "pen") {
      const pts = (d.points || []).map((v: number, i: number) =>
        i % 2 === 0 ? v * w : v * h
      );
      return { points: pts, color: d.color || "#ff0000", width: d.width || 2 };
    }

    if (ann.type === "rect" || ann.type === "highlight") {
      const nx = d.x || 0;
      const ny = d.y || 0;
      const nw = d.width || 0;
      const nh = d.height || 0;
      return {
        x: nx * w,
        y: ny * h,
        width: nw * w,
        height: nh * h,
        color: d.color || "#ffea00",
        opacity: d.opacity ?? 0.3,
        strokeWidth: d.strokeWidth || 2,
      };
    }

    if (ann.type === "comment") {
      const cx = (d.x || 0) * w;
      const cy = (d.y || 0) * h;
      return { x: cx, y: cy, text: d.text || "", color: d.color || "#ff0044" };
    }

    return null;
  };

  // Save annotation to backend (normalize coordinates)
  const saveAnnotation = async (type: string, raw: any) => {
    try {
      if (!pageViewport) return null;
      const w = pageViewport.width;
      const h = pageViewport.height;
      let data: any = {};

      if (type === "pen") {
        const normalized = raw.points.map((v: number, i: number) =>
          i % 2 === 0 ? v / w : v / h
        );
        data.points = normalized;
        data.color = raw.color;
        data.width = raw.width;
      } else if (type === "rect" || type === "highlight") {
        data.x = raw.x / w;
        data.y = raw.y / h;
        data.width = raw.width / w;
        data.height = raw.height / h;
        data.color = raw.color;
        data.opacity = raw.opacity;
        data.strokeWidth = raw.strokeWidth;
      } else if (type === "comment") {
        data.x = raw.x / w;
        data.y = raw.y / h;
        data.text = raw.text;
        data.color = raw.color;
      } else {
        data = raw;
      }

      const token =
        typeof window !== "undefined" ? localStorage.getItem("authToken") || "" : "";
      
      if (!evaluationId) {
        console.warn("Cannot save annotation: No evaluation ID provided");
        return null;
      }

      const res = await fetch(`${API_BASE}/api/evaluations/${evaluationId}/annotations/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ 
          artifact_id: artifactId,
          annotation_type: type,
          annotation_text: JSON.stringify(data), // Store drawing data as JSON string
          line_number: pageNum // Store page number in line_number column
        }),
      });

      if (!res.ok) {
        console.error("Failed to save annotation", await res.text());
        return null;
      }

      const createdRaw = await res.json();
      // Map back to StoredAnnotation format
      const created: StoredAnnotation = {
        ...createdRaw,
        type: createdRaw.annotation_type,
        data: JSON.parse(createdRaw.annotation_text),
        page_number: createdRaw.line_number
      };

      setAnnotations((prev) => [...prev, created]);
      setUndoStack((s) => [...s, { action: "create", ann: created }]);
      setRedoStack([]);
      return created;
    } catch (err) {
      console.error("saveAnnotation error", err);
      return null;
    }
  };

  // Delete annotation (by id) from backend
  const deleteAnnotation = async (id: number | string) => {
    try {
      const token =
        typeof window !== "undefined" ? localStorage.getItem("authToken") || "" : "";
      const res = await fetch(`${API_BASE}/api/annotations/${id}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!res.ok) {
        console.error("Failed to delete annotation", await res.text());
        return false;
      }
      setAnnotations((prev) => prev.filter((a) => a.id !== id));
      setUndoStack((s) => [...s, { action: "delete", annId: id }]);
      setRedoStack([]);
      return true;
    } catch (err) {
      console.error("deleteAnnotation error", err);
      return false;
    }
  };

  // Konva event handlers for drawing
  const handleStageMouseDown = (e: any) => {
    if (!pageViewport || !KonvaModule) return;

    const stage = e.target.getStage();
    const pos = stage?.getPointerPosition();
    if (!pos) return;
    const { x, y } = pos;

    if (tool === "pen") {
      setIsDrawing(true);
      setDrawingPoints([x, y]);
    } else if (tool === "rect" || tool === "highlight") {
      setIsDrawing(true);
      setDrawingPoints([x, y, x, y]); // x1,y1,x2,y2
    } else if (tool === "comment") {
      const text = window.prompt("Comment text:");
      if (text && text.trim().length > 0) {
        const raw = { x, y, text, color };
        void saveAnnotation("comment", raw);
      }
    } else if (tool === "eraser") {
      const shape = stage?.getIntersection({ x, y });
      if (shape && shape.attrs && shape.attrs.annotationId) {
        void deleteAnnotation(shape.attrs.annotationId);
      }
    }
  };

  const handleStageMouseMove = (e: any) => {
    if (!isDrawing || !pageViewport || !KonvaModule) return;

    const stage = e.target.getStage();
    const pos = stage?.getPointerPosition();
    if (!pos) return;
    const { x, y } = pos;

    if (tool === "pen") {
      setDrawingPoints((prev) => [...prev, x, y]);
    } else if (tool === "rect" || tool === "highlight") {
      setDrawingPoints((prev) => {
        const [x1, y1] = prev.slice(0, 2);
        return [x1, y1, x, y];
      });
    }
  };

  const handleStageMouseUp = async () => {
    if (!isDrawing || !pageViewport || !KonvaModule) return;
    setIsDrawing(false);

    if (tool === "pen") {
      const pts = drawingPoints.slice();
      const raw = { points: pts, color, width: lineWidth };
      await saveAnnotation("pen", raw);
      setDrawingPoints([]);
    } else if (tool === "rect" || tool === "highlight") {
      const [x1, y1, x2, y2] = drawingPoints;
      const rx = Math.min(x1, x2);
      const ry = Math.min(y1, y2);
      const rw = Math.abs(x2 - x1);
      const rh = Math.abs(y2 - y1);
      const raw = {
        x: rx,
        y: ry,
        width: rw,
        height: rh,
        color,
        opacity: tool === "highlight" ? 0.35 : 0.0,
        strokeWidth: lineWidth,
      };
      await saveAnnotation(tool === "highlight" ? "highlight" : "rect", raw);
      setDrawingPoints([]);
    }
  };

  // Render server annotations as Konva shapes
  const renderKonvaShapes = () => {
    if (!KonvaModule) return null;
    const { Line, Rect, Circle, Group, Text: KonvaText } = KonvaModule;

    return annotations.map((ann: StoredAnnotation) => {
      const abs = toAbsolute(ann);
      if (!abs) return null;
      const key = `ann-${ann.id}`;

      if (ann.type === "pen") {
        return (
          <Line
            key={key}
            points={abs.points}
            stroke={abs.color}
            strokeWidth={abs.width}
            lineCap="round"
            lineJoin="round"
            tension={0.2}
            globalCompositeOperation={
              tool === "eraser" ? "destination-out" : "source-over"
            }
            onClick={() => setSelectedAnnotationId(ann.id)}
            // @ts-ignore custom attribute
            annotationId={ann.id}
            perfectDrawEnabled={false}
          />
        );
      }

      if (ann.type === "rect" || ann.type === "highlight") {
        return (
          <Rect
            key={key}
            x={abs.x}
            y={abs.y}
            width={abs.width}
            height={abs.height}
            fill={ann.type === "highlight" ? abs.color : "transparent"}
            opacity={ann.type === "highlight" ? abs.opacity : 1}
            stroke={ann.type === "rect" ? abs.color : undefined}
            strokeWidth={abs.strokeWidth ?? 1}
            onClick={() => setSelectedAnnotationId(ann.id)}
            // @ts-ignore custom attribute
            annotationId={ann.id}
          />
        );
      }

      if (ann.type === "comment") {
        return (
          <Group
            key={key}
            x={abs.x}
            y={abs.y}
            onClick={() => setSelectedAnnotationId(ann.id)}
          >
            <Circle radius={8} fill={abs.color} stroke="#fff" strokeWidth={2} />
            <KonvaText text={abs.text} x={14} y={-10} fontSize={13} fill="#111" />
          </Group>
        );
      }

      return null;
    });
  };

  // Live drawing preview
  const currentDrawingElement = () => {
    if (!KonvaModule || !pageViewport || !isDrawing) return null;
    const { Line, Rect } = KonvaModule;

    if (tool === "pen" && drawingPoints.length > 0) {
      return (
        <Line
          points={drawingPoints}
          stroke={color}
          strokeWidth={lineWidth}
          lineCap="round"
          lineJoin="round"
          tension={0.2}
        />
      );
    }

    if ((tool === "rect" || tool === "highlight") && drawingPoints.length === 4) {
      const [x1, y1, x2, y2] = drawingPoints;
      const rx = Math.min(x1, x2);
      const ry = Math.min(y1, y2);
      const rw = Math.abs(x2 - x1);
      const rh = Math.abs(y2 - y1);

      if (tool === "rect") {
        return (
          <Rect
            x={rx}
            y={ry}
            width={rw}
            height={rh}
            stroke={color}
            strokeWidth={lineWidth}
          />
        );
      }

      return <Rect x={rx} y={ry} width={rw} height={rh} fill={color} opacity={0.35} />;
    }

    return null;
  };

  // undo / redo (client-side only)
  const undo = () => {
    const s = [...undoStack];
    if (s.length === 0) return;
    const last = s.pop();
    setUndoStack(s);

    if (last.action === "create") {
      const id = last.ann.id;
      setAnnotations((prev) => prev.filter((a) => a.id !== id));
      setRedoStack((r) => [...r, last]);
    } else if (last.action === "delete") {
      // Could restore from server if needed; for now, just track in redo stack
      setRedoStack((r) => [...r, last]);
    }
  };

  const redo = () => {
    const r = [...redoStack];
    if (r.length === 0) return;
    const item = r.pop();
    setRedoStack(r);

    if (item.action === "create") {
      setAnnotations((prev) => [...prev, item.ann]);
      setUndoStack((u) => [...u, item]);
    }
  };

  return (
    <div
      ref={containerRef}
      className={className}
      style={{
        position: "relative",
        width: stageSize.width,
        height: stageSize.height,
      }}
    >
      <canvas
        ref={canvasRef}
        style={{ display: "block", width: stageSize.width, height: stageSize.height }}
      />
      <div
        ref={textLayerRef}
        aria-hidden
        style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}
      />
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: stageSize.width,
          height: stageSize.height,
          pointerEvents: "auto",
        }}
      >
        {KonvaModule ? (
          <KonvaModule.Stage
            width={stageSize.width}
            height={stageSize.height}
            onMouseDown={handleStageMouseDown}
            onMouseMove={handleStageMouseMove}
            onMouseUp={handleStageMouseUp}
            style={{ background: "transparent" }}
          >
            <KonvaModule.Layer>
              {renderKonvaShapes()}
              {currentDrawingElement()}
            </KonvaModule.Layer>
          </KonvaModule.Stage>
        ) : null}
      </div>

      <div style={{ position: "absolute", right: 12, top: 12 }}>
        <AnnotationToolbar
          tool={tool}
          setTool={(t) => setTool(t)}
          color={color}
          setColor={setColor}
          lineWidth={lineWidth}
          setLineWidth={setLineWidth}
          undo={undo}
          redo={redo}
        />
      </div>

      {/* Basic page controls */}
      <div
        style={{
          position: "absolute",
          left: 12,
          bottom: 12,
          background: "rgba(0,0,0,0.6)",
          color: "#fff",
          padding: 8,
          borderRadius: 6,
        }}
      >
        <button
          onClick={() => setPageNum((p) => Math.max(1, p - 1))}
          style={{ marginRight: 8 }}
        >
          ◀ Prev
        </button>
        <span style={{ margin: "0 8px" }}>
          {pageNum} / {pdfDoc ? pdfDoc.numPages : "?"}
        </span>
        <button
          onClick={() =>
            setPageNum((p) => Math.min(pdfDoc?.numPages || 1, p + 1))
          }
          style={{ marginLeft: 8 }}
        >
          Next ▶
        </button>
      </div>
    </div>
  );
};

export default PdfAnnotationViewer;

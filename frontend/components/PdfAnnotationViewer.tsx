"use client";

/**
 * PdfAnnotationViewer.tsx
 * 
 * Modes:
 * - 'editor': Full annotation capabilities (default) - toolbar visible, can draw/edit annotations
 * - 'reviewer': Read-only with annotations visible - no toolbar, annotations displayed but not editable
 * - 'viewer': Pure document viewer - no annotations loaded or displayed, just PDF viewing with zoom/page controls
 * 
 * - Renders a PDF page into a <canvas> using pdfjs-dist
 * - Renders annotations on top using react-konva (dynamically imported) - except in viewer mode
 * - Adds selection (select tool), delete-selected, Delete-key handling
 * - Avoids showing pdf.js DOM textLayer by scoping a CSS rule in globals.css
 */

import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
} from "react";
import * as pdfjsLib from "pdfjs-dist/build/pdf";
import AnnotationToolbar from "./AnnotationToolbar";

type Tool = "select" | "pen" | "rect" | "highlight" | "comment" | "eraser";
type ViewerMode = "editor" | "reviewer" | "viewer";

interface PdfAnnotationViewerProps {
  artifactId: number;
  fileUrl: string; // blob URL or public URL to PDF
  initialPage?: number;
  className?: string;
  readOnly?: boolean; // Deprecated: use mode='reviewer' instead. Kept for backward compatibility
  mode?: ViewerMode; // 'editor' (default), 'reviewer' (readOnly with annotations), 'viewer' (no annotations)
  externalAnnotations?: StoredAnnotation[]; // Pass annotations externally (e.g., for reviewer view)
  // In-memory mode: annotations managed via callbacks instead of backend API
  inMemoryMode?: boolean; // When true, don't save to backend, use callbacks instead
  onAnnotationsChange?: (annotations: StoredAnnotation[]) => void; // Callback when annotations change (for inMemoryMode)
}

// Export StoredAnnotation type for external use
export type { StoredAnnotation };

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
  readOnly = false,
  mode,
  externalAnnotations,
  inMemoryMode = false,
  onAnnotationsChange,
}) => {
  // Determine effective mode: mode prop takes precedence, then readOnly for backward compatibility
  const effectiveMode: ViewerMode = mode || (readOnly ? "reviewer" : "editor");
  const isViewerMode = effectiveMode === "viewer";
  const isEditorMode = effectiveMode === "editor";
  const isReviewerMode = effectiveMode === "reviewer";

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageNum, setPageNum] = useState(initialPage);
  const [pageViewport, setPageViewport] = useState<pdfjsLib.PageViewport | null>(null);
  const [annotations, setAnnotations] = useState<StoredAnnotation[]>([]);
  // In inMemoryMode, track ALL annotations across all pages (not just current page)
  const [allAnnotationsRef] = useState<{ current: StoredAnnotation[] }>({ current: [] });
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState("var(--warning)");
  const [lineWidth, setLineWidth] = useState(2);
  const [drawingPoints, setDrawingPoints] = useState<number[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [stageSize, setStageSize] = useState({ width: 800, height: 1000 });
  const [undoStack, setUndoStack] = useState<any[]>([]);
  const [redoStack, setRedoStack] = useState<any[]>([]);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<number | string | null>(null);
  const [zoomLevel, setZoomLevel] = useState(0.75); // Default zoom level - 75% for better fit

  // react-konva module (loaded dynamically on client only)
  const [KonvaModule, setKonvaModule] = useState<any | null>(null);

  const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

  // Configure PDF.js worker (served from /public/pdf.worker.min.js)
  useEffect(() => {
    if (typeof window === "undefined") return;
    (pdfjsLib as any).GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js";
    (pdfjsLib as any).GlobalWorkerOptions.disableFontFace = false;
    // ensure we don't accidentally create duplicate DOM text layers from other code:
    (pdfjsLib as any).GlobalWorkerOptions.disableTextLayer = false;
  }, []);

  // Dynamically load react-konva on client only - skip in viewer mode (no annotations needed)
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isViewerMode) return; // Don't load Konva in viewer mode - pure PDF viewing only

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
  }, [isViewerMode]);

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

  // Render selected page to canvas
  const renderPage = useCallback(
    async (num: number) => {
      if (!pdfDoc || !canvasRef.current) return;

      try {
        const page = await pdfDoc.getPage(num);
        const scale = zoomLevel; // Use dynamic zoom level
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;

        // Internal buffer size
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);

        // Visual size (match exactly so Konva uses same coordinates)
        setStageSize({ width: canvas.width, height: canvas.height });
        setPageViewport(viewport);

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const renderCtx = {
          canvasContext: ctx,
          viewport,
          // Explicitly disable text layer
          textLayerMode: 0 as any, // 0 = TextLayerMode.DISABLE
          intent: "display",
          renderInteractiveForms: false,
          // Additional option to ensure no text layer
          includeTextContent: false,
        };

        await page.render(renderCtx).promise;
      } catch (err) {
        console.error("renderPage error", err);
      }
    },
    [pdfDoc, zoomLevel]
  );

  // Zoom controls
  const handleZoomIn = () => setZoomLevel(prev => Math.min(prev + 0.25, 4));
  const handleZoomOut = () => setZoomLevel(prev => Math.max(prev - 0.25, 0.25));
  const handleZoomReset = () => setZoomLevel(0.75); // Reset to 75%

  // Fetch annotations from backend for a page (or use external annotations if provided)
  const fetchAnnotations = useCallback(async (page: number) => {
    // If external annotations are provided (e.g., for reviewer view), filter by page
    if (externalAnnotations) {
      const pageAnnotations = externalAnnotations.filter(a => a.page_number === page);
      setAnnotations(pageAnnotations);
      return;
    }

    try {
      const token =
        typeof window !== "undefined" ? localStorage.getItem("userId") || "" : "";
      const res = await fetch(
        `${API_BASE}/api/artifacts/${artifactId}/annotations?page=${page}`,
        {
          headers: token ? { 'X-User-Id': token } : undefined,
        }
      );
      if (!res.ok) {
        console.warn("Failed to fetch annotations", await res.text());
        setAnnotations([]);
        return;
      }
      const payload = await res.json();
      setAnnotations(payload.annotations || []);
    } catch (err) {
      console.error("fetchAnnotations error", err);
      setAnnotations([]);
    }
  }, [artifactId, externalAnnotations, API_BASE]);

  // Re-render when pdf, page, or zoom changes
  useEffect(() => {
    if (pdfDoc) renderPage(pageNum);
  }, [pdfDoc, pageNum, zoomLevel, renderPage]);

  // Fetch annotations only when page number or artifact changes (not on zoom)
  // Skip in viewer mode - no annotations needed
  // Skip in inMemoryMode - annotations managed externally
  useEffect(() => {
    if (isViewerMode) return; // Don't fetch annotations in viewer mode
    if (inMemoryMode) return; // Don't fetch in inMemoryMode - managed externally
    if (pdfDoc && !externalAnnotations) {
      fetchAnnotations(pageNum);
    }
  }, [pdfDoc, pageNum, artifactId, fetchAnnotations, externalAnnotations, isViewerMode, inMemoryMode]);

  // Update annotations when external annotations prop changes
  // In inMemoryMode, externalAnnotations contains ALL annotations (not just current page)
  useEffect(() => {
    if (externalAnnotations) {
      if (inMemoryMode) {
        // In inMemoryMode, store all annotations and filter to current page for display
        allAnnotationsRef.current = externalAnnotations;
        setAnnotations(externalAnnotations.filter(a => a.page_number === pageNum));
      } else {
        const pageAnnotations = externalAnnotations.filter(a => a.page_number === pageNum);
        setAnnotations(pageAnnotations);
      }
    }
  }, [externalAnnotations, pageNum, inMemoryMode, allAnnotationsRef]);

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
      return { points: pts, color: d.color || "var(--danger)", width: d.width || 2 };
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
        color: d.color || "var(--warning)",
        opacity: d.opacity ?? 0.3,
        strokeWidth: d.strokeWidth || 2,
      };
    }

    if (ann.type === "comment") {
      const cx = (d.x || 0) * w;
      const cy = (d.y || 0) * h;
      return { x: cx, y: cy, text: d.text || "", color: d.color || "var(--danger)" };
    }

    return null;
  };

  // Helper to generate unique ID for in-memory annotations
  const generateInMemoryId = () => `mem_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  // Save annotation - either to backend or in-memory depending on mode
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

      // IN-MEMORY MODE: Don't save to backend, just update local state and call callback
      if (inMemoryMode) {
        const newAnnotation: StoredAnnotation = {
          id: generateInMemoryId(),
          artifact_id: artifactId,
          page_number: pageNum,
          type,
          data,
          created_at: new Date().toISOString(),
        };
        // Update current page display
        const newPageAnnotations = [...annotations, newAnnotation];
        setAnnotations(newPageAnnotations);
        
        // Update all annotations ref and notify parent
        allAnnotationsRef.current = [...allAnnotationsRef.current, newAnnotation];
        
        setUndoStack((s) => [...s, { action: "create", ann: newAnnotation }]);
        setRedoStack([]);
        
        // Notify parent of all annotations (across all pages)
        if (onAnnotationsChange) {
          onAnnotationsChange(allAnnotationsRef.current);
        }
        return newAnnotation;
      }

      // BACKEND MODE: Save to API
      const token =
        typeof window !== "undefined" ? localStorage.getItem("userId") || "" : "";
      const res = await fetch(`${API_BASE}/api/artifacts/${artifactId}/annotations`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { 'X-User-Id': token } : {}),
        },
        body: JSON.stringify({ page_number: pageNum, type, data }),
      });

      if (!res.ok) {
        console.error("Failed to save annotation", await res.text());
        return null;
      }

      const created = await res.json();
      setAnnotations((prev) => [...prev, created]);
      setUndoStack((s) => [...s, { action: "create", ann: created }]);
      setRedoStack([]);
      return created;
    } catch (err) {
      console.error("saveAnnotation error", err);
      return null;
    }
  };

  // Delete annotation (by id) - either from backend or in-memory depending on mode
  const deleteAnnotation = async (id: number | string) => {
    try {
      // IN-MEMORY MODE: Just remove from local state
      if (inMemoryMode) {
        // Remove from current page display
        const newPageAnnotations = annotations.filter((a) => a.id !== id);
        setAnnotations(newPageAnnotations);
        
        // Remove from all annotations ref
        allAnnotationsRef.current = allAnnotationsRef.current.filter((a) => a.id !== id);
        
        // Notify parent
        if (onAnnotationsChange) {
          onAnnotationsChange(allAnnotationsRef.current);
        }
        return true;
      }

      // BACKEND MODE: Delete from API
      const token =
        typeof window !== "undefined" ? localStorage.getItem("userId") || "" : "";
      const res = await fetch(`${API_BASE}/api/annotations/${id}`, {
        method: "DELETE",
        headers: token ? { 'X-User-Id': token } : undefined,
      });
      if (!res.ok) {
        console.error("Failed to delete annotation", await res.text());
        return false;
      }
      setAnnotations((prev) => prev.filter((a) => a.id !== id));
      setUndoStack((s) => [...s, { action: "delete", annId: id }]);
      setRedoStack([]);
      // clear selection if we deleted selected
      setSelectedAnnotationId((sel) => (sel === id ? null : sel));
      return true;
    } catch (err) {
      console.error("deleteAnnotation error", err);
      return false;
    }
  };

  // Konva event handlers for drawing / selection (disabled in readOnly mode)
  const handleStageMouseDown = (e: any) => {
    if (readOnly) return; // Disable interactions in read-only mode
    if (!pageViewport || !KonvaModule) return;

    const stage = e.target.getStage();
    const pos = stage?.getPointerPosition();
    if (!pos) return;
    const { x, y } = pos;

    if (tool === "select") {
      // selection: pick topmost shape at point
      const hit = stage.getIntersection({ x, y });
      if (hit && hit.attrs && hit.attrs.annotationId) {
        setSelectedAnnotationId(hit.attrs.annotationId);
      } else {
        setSelectedAnnotationId(null);
      }
      return;
    }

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
    if (readOnly) return; // Disable interactions in read-only mode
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
    if (readOnly) return; // Disable interactions in read-only mode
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

  // Render stored annotations as Konva shapes
  const renderKonvaShapes = () => {
    if (!KonvaModule) return null;
    const { Line, Rect, Circle, Group, Text: KonvaText } = KonvaModule;

    return annotations.map((ann: StoredAnnotation) => {
      const abs = toAbsolute(ann);
      if (!abs) return null;
      const key = `ann-${ann.id}`;

      const isSelected = selectedAnnotationId === ann.id;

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
            onClick={() => setSelectedAnnotationId(ann.id)}
            // @ts-ignore
            annotationId={ann.id}
            perfectDrawEnabled={false}
            draggable={tool === "select"}
            onDragEnd={(evt: any) => {
              // local-only reposition on drag: translate points by drag delta and update local annotations
              const dx = evt.target.x() - (abs.x || 0);
              const dy = evt.target.y() - (abs.y || 0);
              setAnnotations((prev) =>
                prev.map((a) =>
                  a.id === ann.id
                    ? {
                        ...a,
                        // update absolute preview only; persisted reposition would require server update endpoint
                        data: {
                          ...a.data,
                        },
                      }
                    : a
                )
              );
            }}
            shadowColor={isSelected ? "blue" : undefined}
            shadowBlur={isSelected ? 8 : 0}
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
            // @ts-ignore
            annotationId={ann.id}
            draggable={tool === "select"}
            onDragEnd={(evt: any) => {
              const newX = evt.target.x();
              const newY = evt.target.y();
              // update local annotation coordinates (normalized) so it stays where dragged
              if (pageViewport) {
                const w = pageViewport.width;
                const h = pageViewport.height;
                setAnnotations((prev) =>
                  prev.map((a) =>
                    a.id === ann.id
                      ? {
                          ...a,
                          data: {
                            ...a.data,
                            x: newX / w,
                            y: newY / h,
                          },
                        }
                      : a
                  )
                );
              }
            }}
            shadowColor={isSelected ? "blue" : undefined}
            shadowBlur={isSelected ? 8 : 0}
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
            // @ts-ignore
            annotationId={ann.id}
            draggable={tool === "select"}
            onDragEnd={(evt: any) => {
              const newX = evt.target.x();
              const newY = evt.target.y();
              if (pageViewport) {
                const w = pageViewport.width;
                const h = pageViewport.height;
                setAnnotations((prev) =>
                  prev.map((a) =>
                    a.id === ann.id
                      ? {
                          ...a,
                          data: {
                            ...a.data,
                            x: newX / w,
                            y: newY / h,
                          },
                        }
                      : a
                  )
                );
              }
            }}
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

  // Delete selected helper (used by toolbar)
  const deleteSelected = async () => {
    if (!selectedAnnotationId) return;
    await deleteAnnotation(selectedAnnotationId);
  };

  // Keyboard delete key handler for selection
  useEffect(() => {
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === "Delete" || ev.key === "Backspace") {
        if (selectedAnnotationId && tool === "select") {
          void deleteSelected();
        }
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [selectedAnnotationId, tool]);

  return (
    // add class 'pdf-annotation-viewer' so we can scope CSS to hide pdf.js textLayer inside this viewer
    <div
      ref={containerRef}
      className={`pdf-annotation-viewer ${className || ""}`}
      style={{
        position: "relative",
        width: stageSize.width,
        height: stageSize.height,
        margin: "0 auto", // Center the viewer horizontally
      }}
    >
      {/* PDF canvas */}
      <canvas
  ref={canvasRef}
  style={{
    position: "absolute",
    left: 0,
    top: 0,
    zIndex: 1,
    width: stageSize.width,
    height: stageSize.height,
  }}
/>

      {/* Konva annotation overlay - hidden in viewer mode (pure PDF viewing) */}
      {!isViewerMode && (
<div
  style={{
    position: "absolute",
    left: 0,
    top: 0,
    width: stageSize.width,
    height: stageSize.height,
    pointerEvents: isEditorMode ? "auto" : "none", // Only allow interaction in editor mode
    zIndex: 2,
  }}
>

        {KonvaModule ? (
          <KonvaModule.Stage
            width={stageSize.width}
            height={stageSize.height}
            onMouseDown={isEditorMode ? handleStageMouseDown : undefined}
            onMouseMove={isEditorMode ? handleStageMouseMove : undefined}
            onMouseUp={isEditorMode ? handleStageMouseUp : undefined}
            style={{ background: "transparent" }}
          >
            <KonvaModule.Layer>
              {renderKonvaShapes()}
              {currentDrawingElement()}
            </KonvaModule.Layer>
          </KonvaModule.Stage>
        ) : null}
      </div>
      )}

      {/* Annotation toolbar - only shown in editor mode */}
      {isEditorMode && (
        <div
  style={{
    position: "absolute",
    right: 12,
    top: 12,
    zIndex: 10000,
  }}
>

        <AnnotationToolbar
          tool={tool}
          setTool={(t) => setTool(t)}
          color={color}
          setColor={setColor}
          lineWidth={lineWidth}
          setLineWidth={setLineWidth}
          undo={undo}
          redo={redo}
          selectedId={selectedAnnotationId}
          onDeleteSelected={deleteSelected}
        />
      </div>
      )}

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
    zIndex: 10000,
    display: "flex",
    alignItems: "center",
    gap: 8,
  }}
>
        {/* Page Navigation */}
        <button
          onClick={() => setPageNum((p) => Math.max(1, p - 1))}
          style={{ padding: "4px 8px", cursor: "pointer", borderRadius: 4, border: "none", background: "#444", color: "#fff" }}
          disabled={pageNum <= 1}
        >
          ◀
        </button>
        <span style={{ margin: "0 4px", fontSize: 13 }}>
          {pageNum} / {pdfDoc ? pdfDoc.numPages : "?"}
        </span>
        <button
          onClick={() =>
            setPageNum((p) => Math.min(pdfDoc?.numPages || 1, p + 1))
          }
          style={{ padding: "4px 8px", cursor: "pointer", borderRadius: 4, border: "none", background: "#444", color: "#fff" }}
          disabled={pageNum >= (pdfDoc?.numPages || 1)}
        >
          ▶
        </button>
        
        {/* Zoom Controls Separator */}
        <div style={{ width: 1, height: 20, background: "rgba(255,255,255,0.3)", margin: "0 4px" }} />
        
        {/* Zoom Controls */}
        <button
          onClick={handleZoomOut}
          style={{ padding: "4px 8px", cursor: "pointer", borderRadius: 4, border: "none", background: "#444", color: "#fff", fontWeight: "bold" }}
          disabled={zoomLevel <= 0.25}
          title="Zoom Out"
        >
          −
        </button>
        <span 
          style={{ margin: "0 4px", fontSize: 12, minWidth: 45, textAlign: "center", cursor: "pointer" }}
          onClick={handleZoomReset}
          title="Click to reset zoom"
        >
          {Math.round(zoomLevel * 100)}%
        </span>
        <button
          onClick={handleZoomIn}
          style={{ padding: "4px 8px", cursor: "pointer", borderRadius: 4, border: "none", background: "#444", color: "#fff", fontWeight: "bold" }}
          disabled={zoomLevel >= 4}
          title="Zoom In"
        >
          +
        </button>
      </div>
    </div>
  );
};

export default PdfAnnotationViewer;

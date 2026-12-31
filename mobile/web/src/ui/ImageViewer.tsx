import { useEffect, useState } from "react";

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const STEP = 0.5;
const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100));

/** Full-screen zoomable lightbox for one or more images (tap backdrop/× or Escape to close). */
export function ImageViewer({ urls, startIndex = 0, onClose }: { urls: string[]; startIndex?: number; onClose: () => void }) {
  const [idx, setIdx] = useState(Math.max(0, Math.min(urls.length - 1, startIndex)));
  const [zoom, setZoom] = useState(1);
  const src = urls[idx]!;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "+" || e.key === "=") setZoom((z) => clampZoom(z + STEP));
      else if (e.key === "-") setZoom((z) => clampZoom(z - STEP));
      else if (e.key === "0") setZoom(1);
      else if (e.key === "ArrowLeft" && urls.length > 1) { setIdx((i) => (i - 1 + urls.length) % urls.length); setZoom(1); }
      else if (e.key === "ArrowRight" && urls.length > 1) { setIdx((i) => (i + 1) % urls.length); setZoom(1); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, urls.length]);

  const stepIdx = (delta: number) => {
    setIdx((i) => (i + delta + urls.length) % urls.length);
    setZoom(1);
  };

  return (
    <div
      className="img-viewer"
      role="dialog"
      aria-modal="true"
      aria-label="Image viewer"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="img-viewer-bar">
        {urls.length > 1 && <span className="img-viewer-count">{idx + 1} / {urls.length}</span>}
        <button type="button" aria-label="Zoom out" disabled={zoom <= MIN_ZOOM} onClick={() => setZoom((z) => clampZoom(z - STEP))}>{"\u2212"}</button>
        <button type="button" aria-label="Reset zoom" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
        <button type="button" aria-label="Zoom in" disabled={zoom >= MAX_ZOOM} onClick={() => setZoom((z) => clampZoom(z + STEP))}>+</button>
        <button type="button" aria-label="Close image viewer" onClick={onClose}>{"\u00d7"}</button>
      </div>
      <div
        className="img-viewer-stage"
        onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey || zoom > 1) {
            e.preventDefault();
            setZoom((z) => clampZoom(z + (e.deltaY < 0 ? STEP : -STEP)));
          }
        }}
      >
        {urls.length > 1 && (
          <button type="button" className="img-viewer-nav prev" aria-label="Previous image" onClick={() => stepIdx(-1)}>{"\u2039"}</button>
        )}
        <img
          src={src}
          alt={`Image ${idx + 1} of ${urls.length}`}
          style={{ width: zoom === 1 ? undefined : `${zoom * 100}%`, maxWidth: zoom === 1 ? "100%" : "none", maxHeight: zoom === 1 ? "100%" : "none" }}
          onDoubleClick={() => setZoom((z) => (z > 1 ? 1 : 2))}
        />
        {urls.length > 1 && (
          <button type="button" className="img-viewer-nav next" aria-label="Next image" onClick={() => stepIdx(1)}>{"\u203a"}</button>
        )}
      </div>
    </div>
  );
}

/** Compact horizontal thumbnail strip; tapping any image opens ImageViewer. */
export function ImageStrip({ urls, className = "card-images" }: { urls: string[]; className?: string }) {
  const [openAt, setOpenAt] = useState<number | null>(null);
  if (urls.length === 0) return null;
  return (
    <>
      <div className={className}>
        {urls.map((u, i) => (
          <button
            key={u}
            type="button"
            className="card-image-btn"
            aria-label={`View image ${i + 1} of ${urls.length}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setOpenAt(i);
            }}
          >
            <img src={u} loading="lazy" alt={`Image ${i + 1}`} />
          </button>
        ))}
      </div>
      {openAt !== null && <ImageViewer urls={urls} startIndex={openAt} onClose={() => setOpenAt(null)} />}
    </>
  );
}

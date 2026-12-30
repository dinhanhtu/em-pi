import { useEffect, useRef, useState } from "react";
import {
  CHANGED,
  LOOKS,
  LOOK_LABELS,
  PALETTES,
  PALETTE_CHANGED,
  PALETTE_LABELS,
  currentLook,
  currentPalette,
  setLook,
  setPalette,
} from "../look.ts";
import { LookIcon } from "./icons.tsx";

export function LookButton() {
  const [look, setShownLook] = useState(currentLook);
  const [palette, setShownPalette] = useState(currentPalette);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // The app can change the look or palette from its own screens while this page is open.
  useEffect(() => {
    const syncLook = () => setShownLook(currentLook());
    const syncPalette = () => setShownPalette(currentPalette());
    window.addEventListener(CHANGED, syncLook);
    window.addEventListener(PALETTE_CHANGED, syncPalette);
    return () => {
      window.removeEventListener(CHANGED, syncLook);
      window.removeEventListener(PALETTE_CHANGED, syncPalette);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="look-picker" ref={wrapRef}>
      <button
        className="icon-btn"
        aria-label={`Look: ${PALETTE_LABELS[palette]}, tint ${LOOK_LABELS[look]}`}
        aria-expanded={open}
        aria-haspopup="menu"
        title={`Look: ${PALETTE_LABELS[palette]} · ${LOOK_LABELS[look]}`}
        onClick={() => setOpen((v) => !v)}
      >
        <LookIcon />
      </button>
      {open && (
        <div className="look-menu" role="menu" aria-label="Theme and tint">
          <div className="look-menu-head">Theme</div>
          {PALETTES.map((p) => (
            <button
              key={p}
              type="button"
              role="menuitemradio"
              aria-checked={palette === p}
              onClick={() => setPalette(p)}
            >
              {PALETTE_LABELS[p]}
            </button>
          ))}
          <div className="look-menu-head">Tint</div>
          <div className="look-tint-row">
            {LOOKS.map((l) => (
              <button
                key={l}
                type="button"
                role="menuitemradio"
                aria-checked={look === l}
                onClick={() => setLook(l)}
              >
                {LOOK_LABELS[l]}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

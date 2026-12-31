import { useEffect, useState } from "react";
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
import { MODE_LABELS, useMode } from "./themeMode.ts";
import { usePopover } from "./usePopover.ts";

const MODE_ORDER = ["auto", "light", "dark"] as const;

export function LookButton() {
  const [look, setShownLook] = useState(currentLook);
  const [palette, setShownPalette] = useState(currentPalette);
  const [mode, setMode] = useMode();
  const { open, setOpen, wrapRef } = usePopover();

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

  return (
    <div className="look-picker" ref={wrapRef}>
      <button
        className="icon-btn"
        aria-label={`Look: ${PALETTE_LABELS[palette]}, tint ${LOOK_LABELS[look]}`}
        aria-expanded={open}
        aria-haspopup="menu"
        title={`Look: ${PALETTE_LABELS[palette]} · ${LOOK_LABELS[look]}`}
        onClick={() => setOpen(!open)}
      >
        <LookIcon />
      </button>
      {open && (
        <div className="look-menu" role="menu" aria-label="Mode, theme and tint">
          <div className="look-menu-head">Mode</div>
          <div className="look-tint-row">
            {MODE_ORDER.map((m) => (
              <button key={m} type="button" role="menuitemradio" aria-checked={mode === m} onClick={() => setMode(m)}>
                {MODE_LABELS[m]}
              </button>
            ))}
          </div>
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

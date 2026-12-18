import { useState } from "react";
import { REPLY_MODES, REPLY_MODE_HINT, REPLY_MODE_LABEL, type ReplyMode } from "../replyMode.ts";

/**
 * A small chip inside the message box, at its left, showing the chosen style. A tap lists the three styles in a menu above the box
 * (there is no room for them beside the text), and choosing one shuts it.
 */
export function ReplyModeMini({ mode, onChange }: { mode: ReplyMode; onChange: (m: ReplyMode) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="field-mode" onMouseDown={(e) => e.preventDefault()}>
      {open && (
        <span className="field-mode-menu" role="menu" aria-label="Answer style">
          {REPLY_MODES.map((m) => (
            <button key={m} type="button" role="menuitemradio" aria-checked={mode === m} aria-pressed={mode === m} title={REPLY_MODE_HINT[m]} onClick={() => { onChange(m); setOpen(false); }}>{REPLY_MODE_LABEL[m]}</button>
          ))}
        </span>
      )}
      <button type="button" className="field-mode-chip" aria-expanded={open} title={REPLY_MODE_HINT[mode]} aria-label={`Answer style: ${REPLY_MODE_LABEL[mode]}. Tap to change`} onClick={() => setOpen(!open)}>{REPLY_MODE_LABEL[mode]} {"\u25be"}</button>
    </span>
  );
}

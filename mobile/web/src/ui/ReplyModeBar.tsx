import { useState } from "react";
import { REPLY_MODES, REPLY_MODE_HINT, REPLY_MODE_LABEL, type ReplyMode } from "../replyMode.ts";

/**
 * Explain, Chat or Routine: how the agent is asked to answer the next messages from this pane.
 * Shut it shows only the chosen one, so the row costs little room; a tap opens all three and choosing one shuts it again.
 */
export function ReplyModeBar({ mode, onChange }: { mode: ReplyMode; onChange: (m: ReplyMode) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="keys reply-modes" role="group" aria-label="How the agent answers">
      {open ? REPLY_MODES.map((m) => (
        <button key={m} type="button" aria-pressed={mode === m} title={REPLY_MODE_HINT[m]} onClick={() => { onChange(m); setOpen(false); }}>{REPLY_MODE_LABEL[m]}</button>
      )) : (
        <button type="button" aria-pressed aria-expanded={false} aria-label={`Answer style: ${REPLY_MODE_LABEL[mode]}. Tap to change`} onClick={() => setOpen(true)}>{REPLY_MODE_LABEL[mode]} ▾</button>
      )}
      {!open && <span className="reply-mode-hint">{REPLY_MODE_HINT[mode]}</span>}
    </div>
  );
}

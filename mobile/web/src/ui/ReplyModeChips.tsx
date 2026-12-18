import { useState } from "react";
import { REPLY_MODES, REPLY_MODE_HINT, REPLY_MODE_LABEL, type ReplyMode } from "../replyMode.ts";

/**
 * Explain, Chat or Routine: how the agent is asked to answer the next messages from this pane. These are chips for the
 * start of the saved-messages row, so the two share one line. Shut it shows only the chosen one; a tap opens all three
 * and choosing one shuts it again. What a style does is in the chip's tooltip, with no room to show it in the row.
 */
export function ReplyModeChips({ mode, onChange }: { mode: ReplyMode; onChange: (m: ReplyMode) => void }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return <button type="button" className="chip-btn" aria-pressed aria-expanded={false} title={REPLY_MODE_HINT[mode]} aria-label={`Answer style: ${REPLY_MODE_LABEL[mode]}. Tap to change`} onClick={() => setOpen(true)}>{REPLY_MODE_LABEL[mode]} ▾</button>;
  }
  return (
    <>
      {REPLY_MODES.map((m) => (
        <button key={m} type="button" className="chip-btn" aria-pressed={mode === m} title={REPLY_MODE_HINT[m]} onClick={() => { onChange(m); setOpen(false); }}>{REPLY_MODE_LABEL[m]}</button>
      ))}
    </>
  );
}

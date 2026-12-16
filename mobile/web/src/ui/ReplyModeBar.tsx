import { REPLY_MODES, REPLY_MODE_HINT, REPLY_MODE_LABEL, type ReplyMode } from "../replyMode.ts";

/** Explain, Chat or Routine: how the agent is asked to answer the next messages from this pane. */
export function ReplyModeBar({ mode, onChange }: { mode: ReplyMode; onChange: (m: ReplyMode) => void }) {
  return (
    <div className="keys reply-modes" role="group" aria-label="How the agent answers">
      {REPLY_MODES.map((m) => (
        <button key={m} type="button" aria-pressed={mode === m} title={REPLY_MODE_HINT[m]} onClick={() => onChange(m)}>{REPLY_MODE_LABEL[m]}</button>
      ))}
      <span className="reply-mode-hint">{REPLY_MODE_HINT[mode]}</span>
    </div>
  );
}

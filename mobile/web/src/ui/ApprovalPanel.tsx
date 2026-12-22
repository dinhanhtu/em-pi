import { useEffect, useState } from "react";
import { post } from "../api.ts";
import { usePoll } from "../hooks.ts";
import { approvalGone, approvalStale, choiceOf, isDeny } from "../approvalLogic.ts";
import type { Approval } from "../types.ts";

/** How long a tapped dialog is hidden while omp redraws; after that it is shown again if it is still there. */
const ANSWER_GRACE_MS = 4000;

/** The permission dialog of an omp, Claude Code, Gemini or opencode pane: what it would run, and a button per choice. The server checks the dialog is still this one; `onAnswered` runs once a choice went through. */
export function ApprovalPanel({ paneId, onAnswered }: { paneId: string; onAnswered?: () => void }) {
  const base = `/api/panes/${encodeURIComponent(paneId)}/approval`;
  const open = usePoll<{ approval: Approval | null }>(base, 1000, approvalGone);
  const [sending, setSending] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The dialog stays on screen for a moment after a tap (omp has to redraw), so the panel hides at once and comes back only
  // if the same dialog is still there seconds later: the key did not take.
  const [answered, setAnswered] = useState<string | null>(null);
  useEffect(() => {
    if (answered === null) return;
    const t = setTimeout(() => setAnswered(null), ANSWER_GRACE_MS);
    return () => clearTimeout(t);
  }, [answered]);
  // A dialog of a pane that has closed is not answerable any more, so it is not offered from the last good read.
  const a = open.stopped ? null : open.data?.approval;
  if (!a || a.id === answered) return null;

  const answer = async (i: number) => {
    setSending(i);
    setError(null);
    try {
      await post(base, { id: a.id, choice: choiceOf(a, i) });
      setAnswered(a.id);
      setTimeout(open.reload, 300);
      onAnswered?.();
    } catch (err) {
      // 12 of a day's taps hit a dialog that was already answered elsewhere; the panel re-reads at once so it shows what is there now.
      if (approvalStale(err)) open.reload();
      setError(approvalStale(err) ? "That one was already answered. Showing what is on screen now." : (err as Error).message);
    } finally {
      setSending(null);
    }
  };

  return (
    <section className="ask-panel approval-panel" aria-label={a.question}>
      <strong>{a.question}</strong>
      {a.detail && <pre className="approval-detail">{a.detail}</pre>}
      {error && <div className="error" role="alert">{error}</div>}
      <div className="approval-buttons">
        {a.options.map((label, i) => (
          <button key={label} className={i === 0 ? "primary" : isDeny(label) ? "danger" : ""} disabled={sending !== null} onClick={() => void answer(i)}>{sending === i ? "Sending…" : label}</button>
        ))}
      </div>
    </section>
  );
}

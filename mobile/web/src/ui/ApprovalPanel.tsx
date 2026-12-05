import { useState } from "react";
import { post } from "../api.ts";
import { usePoll } from "../hooks.ts";
import type { Approval } from "../types.ts";

const isDeny = (label: string) => /^(deny|no|reject)\b/i.test(label);
const choiceOf = (a: Approval, i: number): "approve" | "deny" | number => (i === 0 ? "approve" : isDeny(a.options[i]!) ? "deny" : i);

/** The permission dialog of an omp, Claude Code, Gemini or opencode pane: what it would run, and a button per choice. The server checks the dialog is still this one. */
export function ApprovalPanel({ paneId }: { paneId: string }) {
  const base = `/api/panes/${encodeURIComponent(paneId)}/approval`;
  const open = usePoll<{ approval: Approval | null }>(base, 2000);
  const [sending, setSending] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const a = open.data?.approval;
  if (!a) return null;

  const answer = async (i: number) => {
    setSending(i);
    setError(null);
    try {
      await post(base, { id: a.id, choice: choiceOf(a, i) });
      open.reload();
    } catch (err) {
      setError((err as Error).message);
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

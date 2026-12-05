import { useState } from "react";
import { post } from "../api.ts";
import { usePoll } from "../hooks.ts";
import { resetLabel } from "../logic.ts";
import { dueLabel, whenToAt, type When } from "../queueTime.ts";
import type { PaneAccount, Queued } from "../types.ts";

const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/**
 * Messages for later: typed into the agent once their time has come and it has been idle for a few seconds, never over a
 * question and never into a run that is still going. The server keeps them, so they go out with the phone switched off.
 */
export function QueuePanel({ paneId, items, reload }: { paneId: string; items: Queued[]; reload: () => void }) {
  const [text, setText] = useState("");
  const [when, setWhen] = useState<"idle" | "in30" | "in60" | "clock" | `reset-${string}`>("idle");
  const [hhmm, setHhmm] = useState("09:00");
  const [error, setError] = useState<string | null>(null);
  const account = usePoll<PaneAccount & { ok?: boolean }>(`/api/panes/${encodeURIComponent(paneId)}/account`, 60000);
  const resets = (account.data?.windows ?? []).filter((w) => w.resetsAt && w.resetsAt * 1000 > Date.now());

  const choice = (): When => {
    if (when === "in30" || when === "in60") return { kind: "in", minutes: when === "in30" ? 30 : 60 };
    if (when === "clock") return { kind: "clock", hhmm };
    if (when.startsWith("reset-")) return { kind: "reset", resetsAtSec: Number(when.slice(6)) };
    return { kind: "idle" };
  };
  const base = `/api/panes/${encodeURIComponent(paneId)}`;
  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      reload();
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    }
  };
  const add = async () => {
    const at = whenToAt(choice());
    if (at === null) return setError("That time has passed.");
    if (await run(() => post(`${base}/queue`, { text, ...(at !== undefined && { at }) }))) setText("");
  };

  return (
    <section className="card queue" aria-label="Messages for later">
      <textarea aria-label="Message to send later" rows={2} value={text} placeholder="Message to send later" onChange={(e) => setText(e.target.value)} />
      <div className="queue-when" role="radiogroup" aria-label="When to send">
        <label><input type="radio" name="when" checked={when === "idle"} onChange={() => setWhen("idle")} /> When the agent is idle</label>
        <label><input type="radio" name="when" checked={when === "in30"} onChange={() => setWhen("in30")} /> In 30 minutes</label>
        <label><input type="radio" name="when" checked={when === "in60"} onChange={() => setWhen("in60")} /> In 1 hour</label>
        <label>
          <input type="radio" name="when" checked={when === "clock"} onChange={() => setWhen("clock")} /> At{" "}
          <input type="time" aria-label="Time to send" value={hhmm} onChange={(e) => e.target.value && (setHhmm(e.target.value), setWhen("clock"))} />
        </label>
        {resets.map((w) => (
          <label key={w.key}>
            <input type="radio" name="when" checked={when === `reset-${w.resetsAt}`} onChange={() => setWhen(`reset-${w.resetsAt}`)} /> When the {w.key} quota resets ({clock(w.resetsAt! * 1000)}, in {resetLabel(w.resetsAt!)})
          </label>
        ))}
      </div>
      <div className="actions"><button disabled={!text.trim()} onClick={() => void add()}>Queue message</button></div>
      <div className="queue-note">Sent once the agent has been idle for a few seconds: never over a question.</div>
      {error && <div className="error" role="alert">{error}</div>}
      {items.length > 0 && (
        <ul className="queue-list" aria-label="Waiting to be sent">
          {items.map((q) => (
            <li key={q.id}>
              <span className="queue-text">{q.text}</span>
              <small>{dueLabel(q.notBefore, q.createdAt)}</small>
              <button onClick={() => void run(() => post(`/api/queued/${q.id}/cancel`))}>Cancel</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

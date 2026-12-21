import { useEffect, useState } from "react";
import { get, post } from "../api.ts";

interface Digest {
  enabled: boolean;
  time: string;
  tz: string;
  budget: number | null;
  routineBudget: number | null;
}

/** The daily summary: one notification a day with what the agents cost and used. Server-wide; each device can still mute it (a notification channel in the app, a checkbox on the web). */
export function DigestSettings() {
  const [digest, setDigest] = useState<Digest | null>(null);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [limit, setLimit] = useState("");
  const [routineLimit, setRoutineLimit] = useState("");
  const [sending, setSending] = useState(false);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  useEffect(() => {
    get<Digest>("/api/digest").then((d) => (setDigest(d), setLimit(d.budget === null ? "" : String(d.budget)), setRoutineLimit(d.routineBudget === null ? "" : String(d.routineBudget))), (err: Error) => setNote({ text: err.message, bad: true }));
  }, []);

  const save = async (change: Partial<Pick<Digest, "enabled" | "time" | "budget" | "routineBudget">>) => {
    const next = { enabled: digest!.enabled, time: digest!.time, budget: digest!.budget, routineBudget: digest!.routineBudget, ...change };
    setNote(null);
    try {
      const saved = await post<Digest>("/api/digest", { ...next, tz: zone });
      setDigest(saved);
      setLimit(saved.budget === null ? "" : String(saved.budget));
      setRoutineLimit(saved.routineBudget === null ? "" : String(saved.routineBudget));
    } catch (err) {
      setNote({ text: (err as Error).message, bad: true });
    }
  };
  const test = async () => {
    setNote(null);
    setSending(true);
    try {
      const { sent } = await post<{ sent: number }>("/api/digest/test");
      setNote({ text: sent ? "Sent." : "Nothing received it: no browser has notifications on and no app is connected to the server right now. After the server restarts the app takes up to a minute to reconnect, so try again.", bad: sent === 0 });
    } catch (err) {
      setNote({ text: (err as Error).message, bad: true });
    } finally {
      setSending(false);
    }
  };

  if (!digest) return note ? <div className="error" role="alert">{note.text}</div> : null;
  return (
    <section aria-label="Daily summary">
      <h2 className="section">Daily summary</h2>
      {note && <div className={note.bad ? "error" : "notice"} role="alert">{note.text}</div>}
      <label className="snip-opt" data-track="Digest option">
        <input type="checkbox" checked={digest.enabled} onChange={(e) => void save({ enabled: e.target.checked })} />
        <span><strong>Send a summary every day</strong> · today's cost, tokens and requests per agent</span>
      </label>
      <div className="quiet-times">
        <label>At <input type="time" value={digest.time} disabled={!digest.enabled} onChange={(e) => e.target.value && void save({ time: e.target.value })} /></label>
        <button disabled={sending} onClick={() => void test()}>{sending ? "Sending…" : "Send now"}</button>
      </div>
      <div className="quiet-times">
        <label>Warn when a day's cost passes $ <input type="number" inputMode="decimal" min="1" step="1" placeholder="off" value={limit} onChange={(e) => setLimit(e.target.value)} onBlur={() => limit !== (digest.budget === null ? "" : String(digest.budget)) && void save({ budget: limit === "" ? null : Number(limit) })} /></label>
      </div>
      <div className="quiet-times">
        <label>Warn when one routine's day passes $ <input type="number" inputMode="decimal" min="1" step="1" placeholder="off" value={routineLimit} onChange={(e) => setRoutineLimit(e.target.value)} onBlur={() => routineLimit !== (digest.routineBudget === null ? "" : String(digest.routineBudget)) && void save({ routineBudget: routineLimit === "" ? null : Number(routineLimit) })} /></label>
      </div>
    </section>
  );
}

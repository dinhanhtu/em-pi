import { useEffect, useState } from "react";
import { get, post } from "../api.ts";

interface Digest {
  enabled: boolean;
  time: string;
  tz: string;
  budget: number | null;
}

/** The daily summary: one notification a day with what the agents cost and used. Server-wide; each device can still mute it (a notification channel in the app, a checkbox on the web). */
export function DigestSettings() {
  const [digest, setDigest] = useState<Digest | null>(null);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [limit, setLimit] = useState("");
  const [sending, setSending] = useState(false);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  useEffect(() => {
    get<Digest>("/api/digest").then((d) => (setDigest(d), setLimit(d.budget === null ? "" : String(d.budget))), (err: Error) => setNote({ text: err.message, bad: true }));
  }, []);

  const save = async (next: Pick<Digest, "enabled" | "time" | "budget">) => {
    setNote(null);
    try {
      const saved = await post<Digest>("/api/digest", { ...next, tz: zone });
      setDigest(saved);
      setLimit(saved.budget === null ? "" : String(saved.budget));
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
      <label className="snip-opt">
        <input type="checkbox" checked={digest.enabled} onChange={(e) => void save({ enabled: e.target.checked, time: digest.time, budget: digest.budget })} />
        <span><strong>Send a summary every day</strong> · today's cost, tokens and requests per agent</span>
      </label>
      <div className="quiet-times">
        <label>At <input type="time" value={digest.time} disabled={!digest.enabled} onChange={(e) => e.target.value && void save({ enabled: digest.enabled, time: e.target.value, budget: digest.budget })} /></label>
        <button disabled={sending} onClick={() => void test()}>{sending ? "Sending…" : "Send now"}</button>
      </div>
      <div className="quiet-times">
        <label>Warn when a day's cost passes $ <input type="number" inputMode="decimal" min="1" step="1" placeholder="off" value={limit} onChange={(e) => setLimit(e.target.value)} onBlur={() => limit !== (digest.budget === null ? "" : String(digest.budget)) && void save({ enabled: digest.enabled, time: digest.time, budget: limit === "" ? null : Number(limit) })} /></label>
      </div>
    </section>
  );
}

import { useEffect, useState } from "react";
import { get, post } from "../api.ts";

interface Digest {
  enabled: boolean;
  time: string;
  tz: string;
}

/** The daily summary: one notification a day with what the agents cost and used. Server-wide; each device can still mute it (a notification channel in the app, a checkbox on the web). */
export function DigestSettings() {
  const [digest, setDigest] = useState<Digest | null>(null);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [sending, setSending] = useState(false);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  useEffect(() => {
    get<Digest>("/api/digest").then(setDigest, (err: Error) => setNote({ text: err.message, bad: true }));
  }, []);

  const save = async (next: Pick<Digest, "enabled" | "time">) => {
    setNote(null);
    try {
      setDigest(await post<Digest>("/api/digest", { ...next, tz: zone }));
    } catch (err) {
      setNote({ text: (err as Error).message, bad: true });
    }
  };
  const test = async () => {
    setNote(null);
    setSending(true);
    try {
      const { sent } = await post<{ sent: number }>("/api/digest/test");
      setNote({ text: sent ? "Sent." : "Nothing received it: no device has notifications on and no app is connected.", bad: sent === 0 });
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
        <input type="checkbox" checked={digest.enabled} onChange={(e) => void save({ enabled: e.target.checked, time: digest.time })} />
        <span><strong>Send a summary every day</strong> · today's cost, tokens and requests per agent</span>
      </label>
      <div className="quiet-times">
        <label>At <input type="time" value={digest.time} disabled={!digest.enabled} onChange={(e) => e.target.value && void save({ enabled: digest.enabled, time: e.target.value })} /></label>
        <button disabled={sending} onClick={() => void test()}>{sending ? "Sending…" : "Send now"}</button>
      </div>
    </section>
  );
}

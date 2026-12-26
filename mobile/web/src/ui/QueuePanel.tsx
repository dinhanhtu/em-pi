import { useRef, useState } from "react";
import { post, upload } from "../api.ts";
import { usePoll } from "../hooks.ts";
import { resetLabel } from "../logic.ts";
import { dueLabel, editQueuedPrompt, queuedSchedule, resetOfferable, whenToAt, type When } from "../queueTime.ts";
import type { PaneAccount, Queued } from "../types.ts";
import { AttachButton, AttachmentThumbs, RecentStrip, useAttachments } from "./Attachments.tsx";
import { useAsk } from "./AskBox.tsx";
import { GhostTextarea } from "./GhostTextarea.tsx";
import { WordingRow } from "./WordingButton.tsx";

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
  const box = useRef<HTMLTextAreaElement>(null);
  const base = `/api/panes/${encodeURIComponent(paneId)}`;
  const pics = useAttachments(async (file, name, isImage) => (await upload<{ path: string }>(isImage ? `${base}/image` : `${base}/file?name=${encodeURIComponent(name)}`, file)).path);
  const account = usePoll<PaneAccount & { ok?: boolean }>(`/api/panes/${encodeURIComponent(paneId)}/account`, 60000);
  const resets = (account.data?.windows ?? []).filter((w) => w.resetsAt && w.resetsAt * 1000 > Date.now());
  const pictures = pics.files.length > 0;
  const offered = resets.filter((w) => resetOfferable(w.resetsAt!, pictures));
  const picked = when.startsWith("reset-") && !offered.some((w) => `reset-${w.resetsAt}` === when) ? "idle" : when;

  const choice = (): When => {
    if (picked === "in30" || picked === "in60") return { kind: "in", minutes: picked === "in30" ? 30 : 60 };
    if (picked === "clock") return { kind: "clock", hhmm };
    if (picked.startsWith("reset-")) return { kind: "reset", resetsAtSec: Number(picked.slice(6)) };
    return { kind: "idle" };
  };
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
    const files = pics.files.map((f) => f.path);
    if (await run(() => post(`${base}/queue`, { text, ...(files.length > 0 && { files }), ...(at !== undefined && { at }) }))) {
      setText("");
      pics.clear();
    }
  };
  const { ask, node } = useAsk();
  const edit = async (q: Queued) => {
    const prompt = editQueuedPrompt(text, q.pictures ?? 0);
    if (prompt && !(await ask(prompt, "keep editing the queued message"))) return;
    if (!(await run(() => post(`/api/queued/${q.id}/cancel`)))) return;
    const sched = queuedSchedule(q.notBefore, q.createdAt);
    setText(q.text);
    setWhen(sched.when);
    if (sched.hhmm) setHhmm(sched.hhmm);
    box.current?.focus();
  };

  return (
    <section className="card queue" aria-label="Messages for later">
      <RecentStrip pics={pics} />
      <div className="queue-box">
        <AttachButton pics={pics} />
        <GhostTextarea boxRef={box} aria-label="Message to send later" rows={2} value={text} placeholder="Message to send later" onValue={setText} />
      </div>
      <WordingRow text={text} onText={setText} disabled={pics.uploading > 0} onError={setError} />
      <div className="queue-when" role="radiogroup" aria-label="When to send">
        <label><input type="radio" name="when" checked={picked === "idle"} onChange={() => setWhen("idle")} /> When the agent is idle</label>
        <label><input type="radio" name="when" checked={picked === "in30"} onChange={() => setWhen("in30")} /> In 30 minutes</label>
        <label><input type="radio" name="when" checked={picked === "in60"} onChange={() => setWhen("in60")} /> In 1 hour</label>
        <label>
          <input type="radio" name="when" checked={picked === "clock"} onChange={() => setWhen("clock")} /> At{" "}
          <input type="time" aria-label="Time to send" value={hhmm} onChange={(e) => e.target.value && (setHhmm(e.target.value), setWhen("clock"))} />
        </label>
        {offered.map((w) => (
          <label key={w.key}>
            <input type="radio" name="when" checked={picked === `reset-${w.resetsAt}`} onChange={() => setWhen(`reset-${w.resetsAt}`)} /> When the {w.key} quota resets ({clock(w.resetsAt! * 1000)}, in {resetLabel(w.resetsAt!)})
          </label>
        ))}
      </div>
      {pictures && offered.length < resets.length && <div className="queue-note">With pictures a message can wait at most 5 days, so a farther reset is not offered.</div>}
      {/* What is attached rides in the row with the button that sends it, so it costs no line of its own. */}
      <div className="actions queue-actions"><AttachmentThumbs pics={pics} /><button disabled={(!text.trim() && pics.files.length === 0) || pics.uploading > 0} onClick={() => void add()}>Queue message</button></div>
      <div className="queue-note">Sent once the agent has been idle for a few seconds: never over a question.</div>
      {error && <div className="error" role="alert">{error}</div>}
      {items.length > 0 && (
        <ul className="queue-list" aria-label="Waiting to be sent">
          {items.map((q) => (
            <li key={q.id}>
              <span className="queue-text">{q.pictures ? `\u{1F4CE}${q.pictures} ` : ""}{q.text}</span>
              <small>{dueLabel(q.notBefore, q.createdAt)}</small>
              <button onClick={() => void edit(q)}>Edit</button>
              <button onClick={() => void run(() => post(`/api/queued/${q.id}/cancel`))}>Cancel</button>
            </li>
          ))}
        </ul>
      )}
      {node}
    </section>
  );
}

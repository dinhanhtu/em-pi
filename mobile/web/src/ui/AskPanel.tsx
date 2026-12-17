import { useState } from "react";
import { post } from "../api.ts";
import { usePoll } from "../hooks.ts";
import type { AskInfo } from "../types.ts";
import { GhostInput } from "./GhostInput.tsx";

/** What the form already has ticked: the last radio, every checkbox. */
function initial(ask: AskInfo): number[][] {
  return ask.fields.map((f) => {
    const on = f.options.flatMap((o, i) => (o.checked && !o.disabled ? [i] : []));
    return f.multi ? on : on.slice(-1);
  });
}

function AskForm({ paneId, ask, onDone }: { paneId: string; ask: AskInfo; onDone: () => void }) {
  const [picks, setPicks] = useState(() => initial(ask));
  const [typed, setTyped] = useState<string[]>(() => ask.fields.map(() => ""));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A typed answer stands in for the pick of a single-choice question, and comes on top of the ticks of a multi-choice one.
  const has = (qi: number) => typed[qi]!.trim().length > 0;
  const ready = picks.every((p, qi) => p.length > 0 || has(qi));

  const choose = (qi: number, oi: number) => {
    if (!ask.fields[qi]!.multi) setTyped((all) => all.map((t, i) => (i === qi ? "" : t)));
    setPicks((all) => all.map((p, i) => (i !== qi ? p : !ask.fields[qi]!.multi ? [oi] : p.includes(oi) ? p.filter((n) => n !== oi) : [...p, oi])));
  };
  const type = (qi: number, text: string) => {
    setTyped((all) => all.map((t, i) => (i === qi ? text : t)));
    if (!ask.fields[qi]!.multi && text.trim()) setPicks((all) => all.map((p, i) => (i === qi ? [] : p)));
  };
  const send = async () => {
    setSending(true);
    setError(null);
    try {
      await post(`/api/panes/${encodeURIComponent(paneId)}/ask`, { id: ask.id, answers: picks, others: typed.map((t) => t.trim() || null) });
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="ask-panel" aria-label="The agent is asking">
      {ask.fields.map((q, qi) => (
        <fieldset key={qi}>
          <legend>{q.question}</legend>
          {q.options.map((o, oi) => (
            <label key={oi} className="ask-opt" data-track="Answer option">
              <input type={q.multi ? "checkbox" : "radio"} name={`ask-${qi}`} disabled={o.disabled} checked={picks[qi]!.includes(oi)} onChange={() => choose(qi, oi)} />
              <span>{o.label}</span>
            </label>
          ))}
          {q.other && (
            <label className="ask-other">
              <span>Other</span>
              <GhostInput type="text" value={typed[qi] ?? ""} maxLength={300} placeholder="Type your own answer" autoCapitalize="sentences" onValue={(v) => type(qi, v)} />
            </label>
          )}
        </fieldset>
      ))}
      {error && <div className="error" role="alert">{error}</div>}
      <button className="primary" disabled={!ready || sending} onClick={() => void send()}>{sending ? "Sending…" : "Send answer"}</button>
    </section>
  );
}

/** The open ask form of an omp pane, when there is one. Forms that need typing are left to the terminal. */
export function AskPanel({ paneId, onAnswered }: { paneId: string; onAnswered?: () => void }) {
  const open = usePoll<{ ask: AskInfo | null }>(`/api/panes/${encodeURIComponent(paneId)}/ask`, 3000);
  const ask = open.data?.ask;
  if (!ask) return null;
  if (ask.supported) return <AskForm key={ask.id} paneId={paneId} ask={ask} onDone={() => { open.reload(); onAnswered?.(); }} />;
  // A tap cannot fill it in, but the question and its options are still worth reading on a phone, where there is no terminal to look at.
  return (
    <section className="ask-panel" aria-label="The agent is asking">
      {ask.fields.map((q, qi) => (
        <fieldset key={qi}>
          <legend>{q.question}</legend>
          <ol className="ask-read">
            {q.options.map((o, oi) => (
              <li key={oi}>{o.label}</li>
            ))}
          </ol>
        </fieldset>
      ))}
      <p className="ask-note">This one needs typing, so it cannot be answered by tapping. Answer it with Keys (Up/Down, Space, Enter) and the message box, or in the terminal.</p>
    </section>
  );
}

import { useEffect, useState } from "react";
import { questionGone, questionMoved } from "../askErrors.ts";
import { post } from "../api.ts";
import { usePoll } from "../hooks.ts";
import type { AskDeck, AskDeckState, AskInfo } from "../types.ts";
import { GhostInput } from "./GhostInput.tsx";
import { WordingRow } from "./WordingButton.tsx";

/** What the form already has ticked: the last radio, every checkbox. */
function initial(ask: AskInfo): number[][] {
  return ask.fields.map((f) => {
    const on = f.options.flatMap((o, i) => (o.checked && !o.disabled ? [i] : []));
    return f.multi ? on : on.slice(-1);
  });
}

/** Why a text box would refuse `value`, the same rules omp holds it to; null when it takes it. */
function boxProblem(t: NonNullable<AskInfo["fields"][number]["text"]>, value: string): string | null {
  if (!value) return t.required ? "Required" : null;
  if (t.minLength !== undefined && value.length < t.minLength) return `At least ${t.minLength} characters`;
  if (t.pattern) {
    try {
      if (!new RegExp(`^(?:${t.pattern})$`, "v").test(value)) return "Does not match the format asked for";
    } catch {
      // A pattern the browser ignores too.
    }
  }
  return null;
}

type PostAskResult = { ok: boolean; done?: boolean; ask?: AskInfo | null };

/** The server answers 410 when the question was answered or withdrawn in the terminal before the tap arrived; reading the pane again shows what is open now, which says more than an error would. */

function AskForm({ paneId, ask, onUpdate, onDone, onGone }: { paneId: string; ask: AskInfo; onUpdate: (next: AskInfo | null) => void; onDone: () => void; onGone: () => void }) {
  const [picks, setPicks] = useState(() => initial(ask));
  const [typed, setTyped] = useState<string[]>(() => ask.fields.map((f) => f.text?.value ?? ""));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A typed answer stands in for the pick of a single-choice question, and comes on top of the ticks of a multi-choice one.
  const has = (qi: number) => typed[qi]!.trim().length > 0;
  const ready = picks.every((p, qi) => {
    const box = ask.fields[qi]!.text;
    return box ? boxProblem(box, typed[qi]!.trim()) === null : p.length > 0 || has(qi);
  });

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
      const res = await post<PostAskResult>(`/api/panes/${encodeURIComponent(paneId)}/ask`, { id: ask.id, answers: picks, others: typed.map((t, qi) => (ask.fields[qi]!.text ? t.trim() : t.trim() || null)) });
      if (res.done === false && res.ask) onUpdate(res.ask);
      else onDone();
    } catch (err) {
      if (questionGone(err)) onGone();
      else {
        // The terminal moved on while the phone showed an older card or form: read it again now, not at the next 3 s poll.
        if (questionMoved(err)) onGone();
        setError((err as Error).message);
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="ask-panel" aria-label="The agent is asking">
      {ask.fields.map((q, qi) => (
        <fieldset key={qi}>
          <legend>{q.question}</legend>
          {q.text && (
            <>
              {q.hint && <p className="ask-note">{q.hint}</p>}
              <label className="ask-other" data-track="Type an answer">
                <input
                  type="text"
                  value={typed[qi] ?? ""}
                  maxLength={q.text.maxLength ?? 1000}
                  placeholder={q.text.placeholder}
                  aria-label={q.question}
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint={ask.fields.length === 1 ? "send" : "next"}
                  onChange={(e) => type(qi, e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && ask.fields.length === 1 && ready && !sending) void send(); }}
                />
              </label>
              <WordingRow text={typed[qi] ?? ""} onText={(v) => type(qi, v)} disabled={sending} onError={setError} maxLength={q.text.maxLength ?? 1000} />
              {typed[qi]!.trim() !== "" && boxProblem(q.text, typed[qi]!.trim()) && <p className="ask-note" role="status">{boxProblem(q.text, typed[qi]!.trim())}</p>}
            </>
          )}
          {q.options.map((o, oi) => (
            <label key={oi} className="ask-opt" data-track="Answer option">
              <input type={q.multi ? "checkbox" : "radio"} name={`ask-${qi}`} disabled={o.disabled} checked={picks[qi]!.includes(oi)} onChange={() => choose(qi, oi)} />
              <span>
                {o.label}
                {o.description && <small>{o.description}</small>}
              </span>
            </label>
          ))}
          {q.other && (
            <label className="ask-other" data-track="Type an answer">
              <span>Other</span>
              <GhostInput type="text" value={typed[qi] ?? ""} maxLength={300} placeholder="Type your own answer" autoCapitalize="sentences" onValue={(v) => type(qi, v)} />
            </label>
          )}
          {q.other && !q.text && <WordingRow text={typed[qi] ?? ""} onText={(v) => type(qi, v)} disabled={sending} onError={setError} maxLength={300} />}
        </fieldset>
      ))}
      {error && <div className="error" role="alert">{error}</div>}
      <button className="primary" disabled={!ready || sending} onClick={() => void send()}>{sending ? "Sending…" : "Send answer"}</button>
    </section>
  );
}

function AskDeckPanel({ paneId, askId, deck, state, onUpdate, onDone, onGone }: {
  paneId: string;
  askId: string;
  deck: AskDeck;
  state: AskDeckState | null | undefined;
  onUpdate: (next: AskInfo | null) => void;
  onDone: () => void;
  onGone: () => void;
}) {
  const [note, setNote] = useState(state?.note ?? "");
  const [noteDirty, setNoteDirty] = useState(false);
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setNote(state?.note ?? "");
    setNoteDirty(false);
  }, [state?.index, state?.note]);

  if (!state) {
    return (
      <section className="ask-panel" aria-label="The agent is asking">
        <p className="ask-note">A swipe deck ({deck.cards.length} cards) is open, but not visible in the terminal right now.</p>
      </section>
    );
  }

  const act = async (action: "yes" | "no" | "skip" | "back" | "submit") => {
    setSending(action);
    setError(null);
    try {
      const payload: { index: number; action: string; note?: string } = { index: state.index, action };
      if ((action === "yes" || action === "no" || action === "skip") && noteDirty) payload.note = note;
      const res = await post<PostAskResult>(`/api/panes/${encodeURIComponent(paneId)}/ask`, { id: askId, deck: payload });
      if (action === "submit" || res.done) {
        onDone();
      } else if (res.ask) {
        setNote(res.ask.deckState?.note ?? "");
        setNoteDirty(false);
        onUpdate(res.ask);
      }
    } catch (err) {
      if (questionGone(err)) onGone();
      else {
        // The terminal moved on while the phone showed an older card or form: read it again now, not at the next 3 s poll.
        if (questionMoved(err)) onGone();
        setError((err as Error).message);
      }
    } finally {
      setSending(null);
    }
  };

  const card = !state.done ? deck.cards[state.index] : undefined;

  return (
    <section className="ask-panel ask-deck" aria-label="The agent is asking">
      <div className="ask-deck-head">
        <strong>{state.done ? `All ${state.total} cards answered` : `Card ${state.index + 1} of ${state.total}`}</strong>
        <div className="ask-deck-pips" aria-hidden="true">
          {deck.cards.map((_, i) => (
            <span key={i} className={i === state.index ? "pip current" : i < state.index || state.done ? "pip seen" : "pip"} />
          ))}
        </div>
      </div>
      {deck.intro && <p className="ask-note">{deck.intro}</p>}
      {state.previous && <div className="ask-deck-prev">{state.previous}</div>}
      {state.done ? (
        <>
          <div className="ask-deck-card ask-deck-summary">
            <strong>That&apos;s every card</strong>
            {state.tally && <span>{state.tally}</span>}
          </div>
          {error && <div className="error" role="alert">{error}</div>}
          <div className="ask-deck-actions">
            {state.total > 0 && <button disabled={sending !== null} onClick={() => void act("back")}>{sending === "back" ? "Going back…" : "← Back"}</button>}
            <button className="primary" disabled={sending !== null} onClick={() => void act("submit")}>{sending === "submit" ? "Sending…" : "Send answers"}</button>
          </div>
        </>
      ) : card ? (
        <>
          <div className="ask-deck-card">{card.body}</div>
          <label className="ask-other ask-note-row" data-track="Type a note">
            <span>Note (optional)</span>
            <GhostInput
              type="text"
              value={noteDirty ? note : (state.note ?? note)}
              maxLength={300}
              placeholder="Optional note for this card"
              autoCapitalize="sentences"
              onValue={(v) => { setNote(v); setNoteDirty(true); }}
            />
          </label>
          {error && <div className="error" role="alert">{error}</div>}
          <div className="ask-deck-actions">
            <button className="danger" disabled={sending !== null} onClick={() => void act("no")}>{sending === "no" ? "…" : `← ${card.no}`}</button>
            <button disabled={sending !== null} onClick={() => void act("skip")}>{sending === "skip" ? "…" : "Skip"}</button>
            <button className="primary" disabled={sending !== null} onClick={() => void act("yes")}>{sending === "yes" ? "…" : `${card.yes} →`}</button>
          </div>
          {state.index > 0 && (
            <button className="ask-deck-back" data-track="Back to previous card" disabled={sending !== null} onClick={() => void act("back")}>{sending === "back" ? "Going back…" : "↓ Back to previous card"}</button>
          )}
        </>
      ) : null}
    </section>
  );
}

/** The open ask form, swipe deck, or Claude choice menu of a pane, when there is one. Forms with a dropdown, textarea or password box are left to the terminal. */
export function AskPanel({ paneId, onAnswered }: { paneId: string; onAnswered?: () => void }) {
  const open = usePoll<{ ask: AskInfo | null }>(`/api/panes/${encodeURIComponent(paneId)}/ask`, 3000);
  const [override, setOverride] = useState<{ ask: AskInfo | null; base: AskInfo | null | undefined } | null>(null);
  const polled = open.data?.ask;
  const ask = override && polled === override.base ? override.ask : polled;
  if (!ask) return null;
  if (!ask.supported) {
    // A tap cannot fill it in, but the question and its options are still worth reading on a phone, where there is no terminal to look at.
    return (
      <section className="ask-panel" aria-label="The agent is asking">
        {ask.fields.map((q, qi) => (
          <fieldset key={qi}>
            <legend>{q.question}</legend>
            <ol className="ask-read">
              {q.options.map((o, oi) => (
                <li key={oi}>
                  {o.label}
                  {o.description && <small>{o.description}</small>}
                </li>
              ))}
            </ol>
          </fieldset>
        ))}
        <p className="ask-note">This one needs typing, so it cannot be answered by tapping. Answer it with Keys (Up/Down, Space, Enter) and the message box, or in the terminal.</p>
      </section>
    );
  }
  if (ask.deck) {
    return (
      <AskDeckPanel
        key={ask.id}
        paneId={paneId}
        askId={ask.id}
        deck={ask.deck}
        state={ask.deckState}
        onUpdate={(next) => { setOverride({ ask: next, base: polled }); open.reload(); }}
        onDone={() => { setOverride(null); open.reload(); onAnswered?.(); }}
        onGone={() => { setOverride(null); open.reload(); }}
      />
    );
  }
  return (
    <AskForm
      key={ask.id}
      paneId={paneId}
      ask={ask}
      onUpdate={(next) => { setOverride({ ask: next, base: polled }); open.reload(); }}
      onDone={() => { setOverride(null); open.reload(); onAnswered?.(); }}
      onGone={() => { setOverride(null); open.reload(); }}
    />
  );
}

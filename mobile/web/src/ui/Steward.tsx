import { useEffect, useRef, useState, type FormEvent } from "react";
import { usePoll, useStoredFlag, useStoredText } from "../hooks.ts";
import { timeAgo } from "../logic.ts";
import { canListen, canSpeak, listen, say, stopSpeaking } from "../speech.ts";
import { announce, glanceParts, plainReport, SUGGESTED_MODEL } from "../stewardLogic.ts";
import type { Pane, PaneAccount, Status } from "../types.ts";
import { StatusChip } from "./Chip.tsx";
import { ChevronIcon, MicIcon, SpeakerIcon } from "./icons.tsx";
import { ModelField } from "./ModelField.tsx";
import { statusHint } from "./PaneStatusBar.tsx";
import { useSteward } from "./useSteward.ts";

interface Props {
  paneId: string;
  name: string;
  status: Status;
  since: number | null;
  runStart?: number | null;
  git: Pane["git"];
}

/**
 * The agent's state at a glance, kept above the transcript: status, model, context fill and git, with a report in plain
 * words that a cheap model writes on request (or when a run ends) and that can be read aloud. A typed or spoken question
 * is answered from the same facts. The steward only reports: it types nothing into the pane.
 */
export function Steward({ paneId, name, status, since, runStart, git }: Props) {
  const account = usePoll<PaneAccount>(`/api/panes/${encodeURIComponent(paneId)}/account`, 20000);
  const { report, run } = useSteward(paneId);
  const [open, setOpen] = useStoredFlag("steward-open", false);
  const [voice, setVoice] = useStoredFlag("steward-voice", false); // speak when a run ends
  const [auto, setAuto] = useStoredFlag("steward-auto", false); // write a report when a run ends
  const [model, setModel] = useStoredText("steward-model", SUGGESTED_MODEL);
  const [focus, setFocus] = useStoredText("steward-focus", "");
  const [settings, setSettings] = useState(false); // model, focus and toggles: set once, so they stay folded
  const [question, setQuestion] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const stopListening = useRef<() => void>(() => {});
  const parts = glanceParts({ model: account.data?.context?.model ?? null, context: account.data?.context, git });
  const hint = statusHint(status, since, runStart);

  const speak = (text: string) => {
    setSpeaking(true);
    say(text, () => setSpeaking(false));
  };
  const ask = async (q: string) => {
    const text = await run(q, model.trim(), focus.trim());
    if (text && voice) speak(text);
    return text;
  };
  // A run that ends is worth a word: a model report when asked for, else the plain line (voice only).
  const before = useRef<Status | null>(null);
  const latest = useRef({ ask, speak, voice, auto, name });
  latest.current = { ask, speak, voice, auto, name };
  useEffect(() => {
    const line = announce(before.current, status, latest.current.name);
    before.current = status;
    if (!line) return;
    if (latest.current.auto) void latest.current.ask("");
    else if (latest.current.voice) latest.current.speak(line);
  }, [status]);
  useEffect(() => () => { stopListening.current(); stopSpeaking(); }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || report.state === "working") return;
    setQuestion("");
    void ask(q);
  };
  const toggleMic = () => {
    if (listening) return stopListening.current();
    setMicError(null);
    setListening(true);
    stopListening.current = listen(
      (text) => void ask(text), // a spoken question is sent as it ends: the transcript shows what was heard
      (error) => { setListening(false); setMicError(error); },
    );
  };
  const readAloud = () => {
    if (speaking) { stopSpeaking(); setSpeaking(false); return; }
    speak(report.state === "done" && report.text ? report.text : plainReport(name, status, parts));
  };
  const working = report.state === "working";
  return (
    <section className="steward" aria-label="Steward">
      <div className="steward-head">
        <span role="status"><StatusChip status={status} /></span>
        <button className="steward-sum" aria-expanded={open} onClick={() => setOpen(!open)} title={open ? "Hide the steward's controls" : "Ask the steward, choose its model"}>
          <span className="steward-text-col">
            {hint && <span className="steward-hint">{hint}</span>}
            <span className="steward-line">{parts.map((p, i) => <span key={p.text}>{i > 0 && " \u00b7 "}<span className={p.tone === "ok" ? "" : p.tone}>{p.text}</span></span>)}</span>
          </span>
          <ChevronIcon up={open} />
        </button>
        {canSpeak() && (
          <button className="icon-btn steward-icon" aria-label={speaking ? "Stop reading" : "Read the report aloud"} aria-pressed={speaking} data-track="Steward speak" onClick={readAloud}><SpeakerIcon stop={speaking} /></button>
        )}
      </div>
      {(report.state !== "idle" || report.error) && (
        <p className={`steward-report${report.state === "failed" ? " bad" : ""}${open ? "" : " clamp"}`} role="status">
          {working ? (report.asked ? `Asking: ${report.asked}…` : "Writing the report…") : report.state === "failed" ? report.error : report.text}
          {report.state === "done" && report.at && <small> {report.asked ? `Answer to "${report.asked}", ` : ""}{timeAgo(report.at)}</small>}
        </p>
      )}
      {open && (
        <div className="steward-body">
          <div className="actions">
            <button className="primary" data-track="Steward report" disabled={working} onClick={() => void ask("")}>{working ? "Writing…" : "Report now"}</button>
            <button aria-expanded={settings} onClick={() => setSettings(!settings)}>Settings</button>
          </div>
          <form className="steward-ask" onSubmit={submit}>
            <input aria-label="Ask the steward" placeholder={canListen() ? "Ask or tell the steward, or tap the microphone" : "Ask or tell the steward (the keyboard's microphone works here)"} value={question} onChange={(e) => setQuestion(e.target.value)} enterKeyHint="send" />
            {canListen() && <button type="button" className="icon-btn" aria-label={listening ? "Stop listening" : "Speak to the steward"} aria-pressed={listening} data-track="Steward listen" disabled={working} onClick={toggleMic}><MicIcon /></button>}
            <button type="submit" disabled={working || !question.trim()}>Ask</button>
          </form>
          {micError && <p className="sub bad" role="alert">{micError}</p>}
          {settings && (
            <>
            <label className="field">
              <span>What every report should cover</span>
              <input aria-label="What every report should cover" placeholder="for example: failing tests, anything I must decide" value={focus} onChange={(e) => setFocus(e.target.value)} maxLength={300} />
            </label>
            <ModelField label="Steward's model" placeholder="omp's own default" value={model} onChange={setModel} hint={`Suggested ${SUGGESTED_MODEL}: your tiny role, about 3 s a report, none of the Anthropic quota the agents run on. Empty uses omp's default model.`} />
            <div className="steward-toggles">
              {canSpeak() && <button aria-pressed={voice} onClick={() => setVoice(!voice)} title="Say it aloud when a run ends, and read each answer">Speak updates</button>}
              <button aria-pressed={auto} onClick={() => setAuto(!auto)} title="Write a report each time a run ends (one model call each)">Report when a run ends</button>
            </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

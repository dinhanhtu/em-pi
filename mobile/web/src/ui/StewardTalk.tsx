import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useStoredText, useStoredFlag } from "../hooks.ts";
import { timeAgo } from "../logic.ts";
import { canListen, canSpeak, listen, say, stopSpeaking } from "../speech.ts";
import { SUGGESTED_MODEL } from "../stewardLogic.ts";
import { MicIcon } from "./icons.tsx";
import { ModelField } from "./ModelField.tsx";
import type { Report } from "./useSteward.ts";

/** One set of choices for every steward on this device: the model, what to cover, speaking, writing a report by itself. */
export function useStewardPrefs() {
  const [model, setModel] = useStoredText("steward-model", SUGGESTED_MODEL);
  const [focus, setFocus] = useStoredText("steward-focus", "");
  const [voice, setVoice] = useStoredFlag("steward-voice", false);
  const [auto, setAuto] = useStoredFlag("steward-auto", false);
  return { model, setModel, focus, setFocus, voice, setVoice, auto, setAuto };
}
export type Prefs = ReturnType<typeof useStewardPrefs>;

/** Reading aloud, with the button's pressed state; it stops when the view is left. */
export function useSpeaker() {
  const [speaking, setSpeaking] = useState(false);
  const speak = useCallback((text: string) => {
    setSpeaking(true);
    say(text, () => setSpeaking(false));
  }, []);
  const toggle = (text: string) => {
    if (!speaking) return speak(text);
    stopSpeaking();
    setSpeaking(false);
  };
  useEffect(() => () => stopSpeaking(), []);
  return { speaking, speak, toggle };
}

export function StewardReport({ report, open }: { report: Report; open: boolean }) {
  if (report.state === "idle" && !report.error) return null;
  const working = report.state === "working";
  return (
    <p className={`steward-report${report.state === "failed" ? " bad" : ""}${open ? "" : " clamp"}`} role="status">
      {working ? (report.asked ? `Asking: ${report.asked}…` : "Writing the report…") : report.state === "failed" ? report.error : report.text}
      {report.state === "done" && report.at && <small> {report.asked ? `Answer to "${report.asked}", ` : ""}{timeAgo(report.at)}</small>}
    </p>
  );
}

interface TalkProps {
  report: Report;
  /** Writes the report (""), or answers a typed or spoken question. */
  ask: (q: string) => Promise<unknown>;
  prefs: Prefs;
  autoLabel: string;
  autoTitle: string;
  voiceTitle: string;
  /** A switch kept on the server, so it works with the app closed. */
  notify?: { on: boolean; set: (on: boolean) => void; title: string };
  /** Reading finish and needs-you alerts aloud on this device. */
  alerts?: { on: boolean; set: (on: boolean) => void; blocked: boolean };
  /** Only the question box: the report button and the settings stay on the desk. */
  bare?: boolean;
}

/** The part of a steward that is opened on purpose: a report now, a question typed or spoken, and the choices. */
export function StewardTalk({ report, ask, prefs, autoLabel, autoTitle, voiceTitle, notify, alerts, bare }: TalkProps) {
  const [settings, setSettings] = useState(false); // model, focus and toggles: set once, so they stay folded
  const [question, setQuestion] = useState("");
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const stopListening = useRef<() => void>(() => {});
  useEffect(() => () => stopListening.current(), []);
  const working = report.state === "working";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || working) return;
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
  return (
    <div className="steward-body">
      {!bare && <div className="actions">
        <button className="primary" data-track="Steward report" disabled={working} onClick={() => void ask("")}>{working ? "Writing…" : "Report now"}</button>
        <button aria-expanded={settings} onClick={() => setSettings(!settings)}>Settings</button>
      </div>}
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
            <input aria-label="What every report should cover" placeholder="for example: failing tests, anything I must decide" value={prefs.focus} onChange={(e) => prefs.setFocus(e.target.value)} maxLength={300} />
          </label>
          <ModelField label="Steward's model" placeholder="omp's own default" value={prefs.model} onChange={prefs.setModel} hint={`Suggested ${SUGGESTED_MODEL}: your tiny role, about 3 s a report, none of the Anthropic quota the agents run on. Empty uses omp's default model. The same choice serves every steward on this device.`} />
          <div className="steward-toggles">
            {canSpeak() && <button aria-pressed={prefs.voice} onClick={() => prefs.setVoice(!prefs.voice)} title={voiceTitle}>Speak updates</button>}
            <button aria-pressed={prefs.auto} onClick={() => prefs.setAuto(!prefs.auto)} title={autoTitle}>{autoLabel}</button>
            {alerts && <button aria-pressed={alerts.on} onClick={() => alerts.set(!alerts.on)} title="Read each finish or needs-you alert aloud while this page is open">Read alerts aloud</button>}
            {notify && <button aria-pressed={notify.on} onClick={() => notify.set(!notify.on)} title={notify.title}>Notify in plain words</button>}
          </div>
          {alerts?.on && alerts.blocked && <p className="sub" role="status">The browser will not speak until this page is tapped once.</p>}
        </>
      )}
    </div>
  );
}

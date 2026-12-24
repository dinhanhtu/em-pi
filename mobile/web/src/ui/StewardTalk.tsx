import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { uploadAttachment } from "../attachUpload.ts";
import { useRecent, useStoredText, useStoredFlag } from "../hooks.ts";
import { READ_NEW_KEY, READ_OPEN_KEY } from "./useReadOnOpen.ts";
import { timeAgo } from "../logic.ts";
import { probeServerVoice } from "../serverVoice.ts";
import { DEFAULT_RATE, RATES, RATE_KEY, VOICE_KEY, canSpeak, say, stopSpeaking, voiceChoices, type VoiceChoice } from "../speech.ts";
import { SUGGESTED_MODEL } from "../stewardLogic.ts";
import { AttachButton, AttachmentStrip, useAttachments } from "./Attachments.tsx";
import { ClearField } from "./ClearField.tsx";
import { MicButton } from "./MicButton.tsx";
import { ModelField } from "./ModelField.tsx";
import type { Report } from "./useSteward.ts";
import { GhostInput } from "./GhostInput.tsx";
import { GhostLayer } from "./Ghost.tsx";
import { fromList } from "./ghostList.ts";
import "./inlineGhost.css";
import { AtProjects } from "./AtProjects.tsx";
import { RouterHealth, StewardRoute } from "./StewardRoute.tsx";
import { useGhost } from "./useGhost.ts";

const VOICE_UPDATES_KEY = "steward-voice";
const AUTO_REPORT_KEY = "steward-auto";

/** One set of choices for every steward on this device: the model, what to cover, speaking, writing a report by itself. */
export function useStewardPrefs() {
  const [model, setModel] = useStoredText("steward-model", SUGGESTED_MODEL);
  const [focus, setFocus] = useStoredText("steward-focus", "");
  const [voice, setVoice] = useStoredFlag(VOICE_UPDATES_KEY, true);
  const [auto, setAuto] = useStoredFlag(AUTO_REPORT_KEY, false);
  return { model, setModel, focus, setFocus, voice, setVoice, auto, setAuto };
}
export type Prefs = ReturnType<typeof useStewardPrefs>;

/** The two switches the pane page keeps in its Settings chip, one shut sub-chip: say updates aloud, write a report when a run ends. `onDone` runs after a switch is used. */
export function StewardSwitches({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [voice, setVoice] = useStoredFlag(VOICE_UPDATES_KEY, true);
  const [auto, setAuto] = useStoredFlag(AUTO_REPORT_KEY, false);
  const speaks = canSpeak();
  const on = (flip: () => void) => () => { flip(); setOpen(false); onDone(); };
  if (!open) return <button aria-expanded={false} aria-pressed={auto || (speaks && voice)} aria-label="Reports. Tap to change" onClick={() => setOpen(true)}>Reports {"\u25be"}</button>;
  return (
    <>
      {speaks && <button aria-pressed={voice} title="Say it aloud when a run ends, and read each answer" onClick={on(() => setVoice(!voice))}>Speak updates</button>}
      <button aria-pressed={auto} title="Write a report each time a run ends (one model call each)" onClick={on(() => setAuto(!auto))}>Report when a run ends</button>
    </>
  );
}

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

/** How fast and with which voice the reports are read: "Best available" lets the device choose its most natural one; a change is tried out at once. */
function VoiceSettings() {
  const [name, setName] = useStoredText(VOICE_KEY, "");
  const [rate, setRate] = useStoredText(RATE_KEY, DEFAULT_RATE);
  const [voices, setVoices] = useState<VoiceChoice[]>(voiceChoices);
  // A browser loads its voices a moment after the page does, and the host answers whether it has one.
  useEffect(() => {
    probeServerVoice().then(() => setVoices(voiceChoices()));
    const synth = (globalThis as { speechSynthesis?: EventTarget }).speechSynthesis;
    const refresh = () => setVoices(voiceChoices());
    synth?.addEventListener("voiceschanged", refresh);
    return () => synth?.removeEventListener("voiceschanged", refresh);
  }, []);
  const sample = () => window.setTimeout(() => say("This is how the steward sounds."), 0); // after the choice is stored, which speak reads
  return (
    <>
      <label className="field">
        <span>Speed</span>
        <select aria-label="Reading speed" value={(RATES as readonly string[]).includes(rate) ? rate : DEFAULT_RATE} style={{ minHeight: 44 }} onChange={(e) => { setRate(e.target.value); sample(); }}>
          {RATES.map((r) => <option key={r} value={r}>{r === "1" ? "Normal" : `${r}\u00d7`}</option>)}
        </select>
      </label>
      {voices.length >= 2 && (
        <label className="field">
          <span>Voice</span>
          <select aria-label="Voice" value={voices.some((v) => v.name === name) ? name : ""} style={{ minHeight: 44 }} onChange={(e) => { setName(e.target.value); sample(); }}>
            <option value="">Best available</option>
            {voices.map((v) => <option key={v.name} value={v.name}>{v.label}</option>)}
          </select>
        </label>
      )}
    </>
  );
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
  /** Reading needs-you alerts aloud on this device. */
  alerts?: { on: boolean; set: (on: boolean) => void; blocked: boolean };
  /** "Send commands without asking" for "tell <pane> ...". */
  tell?: { on: boolean; set: (on: boolean) => void };
  /** Only the question box: the report button and the settings stay on the desk. */
  bare?: boolean;
}

/** Whether a pane that needs you reads its agent's last message when opened, and each new one while it stays open; kept on this device, read by the pane view. */
function PaneReadSwitches() {
  const [onOpen, setOnOpen] = useStoredFlag(READ_OPEN_KEY, true);
  const [fresh, setFresh] = useStoredFlag(READ_NEW_KEY, false);
  return (
    <>
      <button aria-pressed={onOpen} onClick={() => setOnOpen(!onOpen)} title="Read the agent's last message aloud when a pane that needs you is opened">Read a needs-you pane when opened</button>
      <button aria-pressed={fresh} onClick={() => setFresh(!fresh)} title="Read each new message from the agent aloud while its pane is open">Read new messages in an open pane</button>
    </>
  );
}

/** The part of a steward that is opened on purpose: a report now, a question typed or spoken, and the choices. */
export function StewardTalk({ report, ask, prefs, autoLabel, autoTitle, voiceTitle, notify, alerts, tell, bare }: TalkProps) {
  const [settings, setSettings] = useState(false); // model, focus and toggles: set once, so they stay folded
  const [question, setQuestion] = useState("");
  const [sent] = useRecent();
  const box = useRef<HTMLInputElement>(null);
  const ghost = useGhost(question, true, box, fromList(sent), setQuestion);
  const pics = useAttachments(uploadAttachment);
  const { files, uploading, clear } = pics;
  const working = report.state === "working";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if ((!q && files.length === 0) || working || uploading > 0) return;
    setQuestion("");
    void ask([...files.map((f) => `@${f.path}`), q].filter(Boolean).join(" "));
    clear();
  };
  return (
    <div className="steward-body">
      {!bare && <div className="actions">
        <button className="primary" data-track="Steward report" disabled={working} onClick={() => void ask("")}>{working ? "Writing…" : "Report now"}</button>
        <button aria-expanded={settings} onClick={() => setSettings(!settings)}>Settings</button>
      </div>}
      <form className="steward-ask" onSubmit={submit}>
        <ClearField value={question} onClear={() => setQuestion("")} inlineGhost={!!ghost.rest && !ghost.clipped}>
          <input ref={box} aria-label="Ask the steward" placeholder="Ask or tell the steward" value={question} onChange={(e) => setQuestion(e.target.value)} onSelect={ghost.sync} onKeyDown={ghost.onKeyDown} enterKeyHint="send" />
          <GhostLayer line={question} ghost={ghost} />
        </ClearField>
        <AttachButton pics={pics} />
        <MicButton disabled={working} onText={(said) => setQuestion((old) => (old.trim() ? `${old.trimEnd()} ${said}` : said))} />
        <button type="submit" disabled={working || uploading > 0 || (!question.trim() && files.length === 0)}>Ask</button>
        <StewardRoute question={question} disabled={working || uploading > 0} />
      </form>
      <AtProjects text={question} onText={(next) => { setQuestion(next); box.current?.focus(); }} />
      <AttachmentStrip pics={pics} />
      {!canSpeak() && <p className="sub" role="status">This browser has no speech voice, so reports are shown but not read aloud.</p>}
      {settings && (
        <>
          <label className="field">
            <span>What every report should cover</span>
            <GhostInput aria-label="What every report should cover" placeholder="for example: failing tests, anything I must decide" value={prefs.focus} onValue={prefs.setFocus} maxLength={300} />
          </label>
          <ModelField label="Steward's model" placeholder="omp's own default" value={prefs.model} onChange={prefs.setModel} hint={`Suggested ${SUGGESTED_MODEL}: your tiny role, about 3 s a report, none of the Anthropic quota the agents run on. Empty uses omp's default model. The same choice serves every steward on this device.`} />
          <RouterHealth />
          {canSpeak() && <VoiceSettings />}
          <div className="steward-toggles">
            {canSpeak() && <button aria-pressed={prefs.voice} onClick={() => prefs.setVoice(!prefs.voice)} title={voiceTitle}>Speak updates</button>}
            <button aria-pressed={prefs.auto} onClick={() => prefs.setAuto(!prefs.auto)} title={autoTitle}>{autoLabel}</button>
            {canSpeak() && <PaneReadSwitches />}
            {alerts && <button aria-pressed={alerts.on} onClick={() => alerts.set(!alerts.on)} title="Read each needs-you alert (an agent asking or wanting approval) aloud while this page is open">Read needs-you alerts aloud</button>}
            {tell && <button aria-pressed={tell.on} onClick={() => tell.set(!tell.on)} title={'Off: "tell raspberry to ..." shows the message and waits for your Send. On: it goes to that agent at once, here, in a pane\'s message box and when typed in omp or claude (all devices)'}>Send commands without asking</button>}
            {notify && <button aria-pressed={notify.on} onClick={() => notify.set(!notify.on)} title={notify.title}>Notify in plain words</button>}
          </div>
          {alerts?.on && alerts.blocked && <p className="sub" role="status">The browser will not speak until this page is tapped once.</p>}
        </>
      )}
    </div>
  );
}

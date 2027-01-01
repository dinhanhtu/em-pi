import { useEffect, useRef, useState } from "react";
import { appBridge } from "../appBridge.ts";
import { micLabel, micTapAction, type MicPhase } from "../micLogic.ts";
import { MicIcon } from "./icons.tsx";

// What this phone's MediaRecorder can produce; the server decodes whichever it is. Android gives webm/opus, iOS mp4/aac.
const mimeOf = (): string => {
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"]) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) return m;
  }
  return "";
};

// The Android app records with the phone's own recorder (android/.../Recorder.java) because the WebView's getUserMedia can fail
// there with "Could not start audio source". It is reached over the app's message channel (appBridge.ts): "rec.start" answers
// "" when recording, else why not; "rec.stop" answers the clip as base64, or "!" and why not.

type Engine = "tinyasr" | "whisper" | "gemini";
type Engines = Partial<Record<Engine, boolean>>;
// Order is the host's preference; the badge letter and name are what the switch shows.
const ENGINES: Engine[] = ["tinyasr", "whisper", "gemini"];
const BADGE: Record<Engine, [string, string]> = { tinyasr: ["T", "tinyasr"], whisper: ["W", "Whisper"], gemini: ["G", "Gemini"] };
type Phase = MicPhase;

/**
 * A mic that records a few seconds, sends it to /api/stt, and hands the text back for the message box.
 * Absent where no speech-to-text is set up. tinyasr (English or Vietnamese as spoken) is the default; Whisper and Gemini
 * (always English) are used only if the person picks one, so the switch shows only when the host offers more than one.
 */
export function MicButton({ onText, disabled }: { onText: (text: string) => void; disabled?: boolean }) {
  const [engines, setEngines] = useState<Engines | null>(null);
  const [engine, setEngine] = useState<string | null>(() => localStorage.getItem("stt-engine"));
  const [phase, setPhase] = useState<Phase>("idle");
  const [err, setErr] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const stream = useRef<MediaStream | null>(null);
  const viaApp = useRef(false);

  // Stop the recorder and free the mic device; a capture left open is what makes the next getUserMedia NotReadableError.
  const release = () => {
    if (viaApp.current) {
      viaApp.current = false;
      try {
        appBridge()?.call("rec.stop").catch(() => {}); // the clip is dropped
      } catch {
        /* nothing was recording */
      }
    }
    if (rec.current) {
      rec.current.onstop = null;
      try {
        if (rec.current.state !== "inactive") rec.current.stop();
      } catch {
        /* already stopped */
      }
      rec.current = null;
    }
    for (const t of stream.current?.getTracks() ?? []) t.stop();
    stream.current = null;
  };

  // Hooks stay above the early return below: the host answers after the first render, and a hook added then breaks React (#310).
  useEffect(() => release, []);

  useEffect(() => {
    let live = true;
    fetch("/api/stt").then((r) => r.json()).then((j: { engines?: Engines }) => live && setEngines(j.engines ?? {})).catch(() => live && setEngines({}));
    return () => void (live = false);
  }, []);

  const offered = ENGINES.filter((e) => engines?.[e]);
  if (offered.length === 0) return null;
  // The chosen engine must actually be available; fall back to the first the host runs.
  const use = offered.find((e) => e === engine) ?? offered[0]!;

  const send = async (blob: Blob) => {
    if (!blob.size) return void setPhase("idle");
    try {
      const r = await fetch(`/api/stt?engine=${use}`, { method: "POST", headers: { "content-type": blob.type || "audio/webm" }, body: blob });
      const j = (await r.json()) as { ok?: boolean; text?: string; error?: string };
      if (j.ok && j.text) onText(j.text);
      else setErr(j.error ?? "Could not make out any words.");
    } catch {
      setErr("Could not reach the server.");
    } finally {
      setPhase("idle");
    }
  };

  // Android WebView reports NotReadableError when the device was only just released, and also when the default echo-cancelled
  // (voice-communication) source cannot start while another app holds audio. So: plain capture, a short wait and again, then raw capture.
  const open = async (): Promise<MediaStream> => {
    const raw = { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } };
    let last: unknown;
    for (const [wait, constraints] of [[0, { audio: true }], [300, { audio: true }], [150, raw]] as const) {
      if (wait) await new Promise((r) => setTimeout(r, wait));
      try {
        return await navigator.mediaDevices.getUserMedia(constraints);
      } catch (e) {
        if ((e as Error)?.name !== "NotReadableError") throw e;
        last = e;
      }
    }
    throw last;
  };

  const start = async () => {
    setErr(null);
    setPhase("start"); // opening the microphone takes a moment; until it answers, more taps must not start it again
    release(); // never stack two capture sessions; a leaked one is what the retry below is guarding against
    const app = appBridge();
    if (app) {
      const why = await app.call<string>("rec.start").catch((e: Error) => e.message);
      if (why) {
        setPhase("idle");
        return setErr(`The microphone would not start (${why}).`);
      }
      viaApp.current = true;
      return setPhase("rec");
    }
    try {
      const s = await open();
      stream.current = s;
      const mime = mimeOf();
      const mr = new MediaRecorder(s, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      mr.onstop = () => {
        for (const t of s.getTracks()) t.stop();
        stream.current = null;
        void send(new Blob(chunks.current, { type: mime || "audio/webm" }));
      };
      rec.current = mr;
      mr.start();
      setPhase("rec");
    } catch (e) {
      release();
      setPhase("idle");
      const name = (e as Error)?.name;
      setErr(
        name === "NotReadableError"
          ? `The microphone would not start (${(e as Error).message || "busy"}). Force-stop em-pi in the phone's app settings and open it again; if it still fails, another app (a call, recorder or assistant) holds the mic.`
          : name === "NotAllowedError"
            ? "Microphone permission is off — turn it on for em-pi in the phone's app settings."
            : name && name !== "Error"
              ? `Microphone unavailable (${name}).`
              : "No microphone, or permission was declined.",
      );
    }
  };

  const stop = async () => {
    if (viaApp.current) {
      viaApp.current = false;
      setPhase("work");
      const out = await (appBridge()?.call<string>("rec.stop") ?? Promise.resolve("!Not recording.")).catch((e: Error) => `!${e.message}`);
      if (out.startsWith("!")) {
        setErr(out.slice(1));
        return setPhase("idle");
      }
      const bin = atob(out);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return void send(new Blob([bytes], { type: "audio/mp4" }));
    }
    rec.current?.stop(); // onstop stops the tracks and sends the clip
    rec.current = null;
    setPhase("work");
  };

  const swap = () => {
    const next = offered[(offered.indexOf(use) + 1) % offered.length]!;
    localStorage.setItem("stt-engine", next);
    setEngine(next);
  };

  const label = micLabel(phase);
  return (
    <>
      <button type="button" className={`mic-btn${phase === "rec" ? " recording" : ""}`} aria-label={label} aria-pressed={phase === "rec"} title={err ?? label} disabled={disabled || phase === "work" || phase === "start"} onClick={() => { const a = micTapAction(phase); if (a === "start") void start(); else if (a === "stop") stop(); }}>
        {phase === "work" || phase === "start" ? <span className="mic-spin" aria-hidden="true" /> : <MicIcon />}
      </button>
      {offered.length > 1 && <button type="button" className="mic-engine" aria-label={`Transcribe with ${BADGE[use][1]}; tap to switch`} title="Switch voice engine" onClick={swap}>{BADGE[use][0]}</button>}
      {err && <span className="mic-err" role="alert" onClick={() => setErr(null)}>{err}</span>}
    </>
  );
}

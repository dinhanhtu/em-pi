import { useEffect, useRef, useState } from "react";
import { MicIcon } from "./icons.tsx";

// What this phone's MediaRecorder can produce; the server decodes whichever it is. Android gives webm/opus, iOS mp4/aac.
const mimeOf = (): string => {
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"]) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) return m;
  }
  return "";
};

type Engines = { whisper?: boolean; gemini?: boolean };
type Phase = "idle" | "rec" | "work";

/**
 * A mic that records a few seconds, sends it to /api/stt, and hands the English text back for the message box.
 * Absent where no speech-to-text is set up. Whisper runs on the host; Gemini is used only if the person picks it
 * and the host offers both, so the choice shows only then.
 */
export function MicButton({ onText, disabled }: { onText: (text: string) => void; disabled?: boolean }) {
  const [engines, setEngines] = useState<Engines | null>(null);
  const [engine, setEngine] = useState<"whisper" | "gemini">(() => (localStorage.getItem("stt-engine") === "gemini" ? "gemini" : "whisper"));
  const [phase, setPhase] = useState<Phase>("idle");
  const [err, setErr] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  useEffect(() => {
    let live = true;
    fetch("/api/stt").then((r) => r.json()).then((j: { engines?: Engines }) => live && setEngines(j.engines ?? {})).catch(() => live && setEngines({}));
    return () => void (live = false);
  }, []);

  if (!engines || (!engines.whisper && !engines.gemini)) return null;
  // The chosen engine must actually be available; fall back to whichever the host runs.
  const use: "whisper" | "gemini" = engines[engine] ? engine : engines.whisper ? "whisper" : "gemini";
  const bothOffered = !!engines.whisper && !!engines.gemini;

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

  const start = async () => {
    setErr(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = mimeOf();
      const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      mr.onstop = () => {
        for (const t of stream.getTracks()) t.stop();
        void send(new Blob(chunks.current, { type: mime || "audio/webm" }));
      };
      rec.current = mr;
      mr.start();
      setPhase("rec");
    } catch {
      setErr("No microphone, or permission was declined.");
    }
  };

  const stop = () => {
    rec.current?.stop();
    rec.current = null;
    setPhase("work");
  };

  const swap = () => {
    const next = use === "whisper" ? "gemini" : "whisper";
    localStorage.setItem("stt-engine", next);
    setEngine(next);
  };

  const label = phase === "rec" ? "Stop and transcribe" : phase === "work" ? "Transcribing" : "Record a voice message";
  return (
    <>
      <button type="button" className={`mic-btn${phase === "rec" ? " recording" : ""}`} aria-label={label} aria-pressed={phase === "rec"} title={err ?? label} disabled={disabled || phase === "work"} onClick={() => (phase === "rec" ? stop() : phase === "idle" ? void start() : undefined)}>
        {phase === "work" ? <span className="mic-spin" aria-hidden="true" /> : <MicIcon />}
      </button>
      {bothOffered && <button type="button" className="mic-engine" aria-label={`Transcribe with ${use === "whisper" ? "Whisper" : "Gemini"}; tap to switch`} title="Switch voice engine" onClick={swap}>{use === "whisper" ? "W" : "G"}</button>}
    </>
  );
}

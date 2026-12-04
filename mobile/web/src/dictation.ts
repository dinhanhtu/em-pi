import { useCallback, useEffect, useRef, useState } from "react";
import { get, upload } from "./api.ts";
import { MAX_SECONDS, canRecord, micError, startRecording, type Recording } from "./voice.ts";

export type Phase = "idle" | "recording" | "transcribing";

let availability: Promise<boolean> | null = null;
/** Whether this browser can record and the server can transcribe; asked once per page load. */
const available = (): Promise<boolean> => (availability ??= canRecord() ? get<{ available: boolean }>("/api/transcribe").then((r) => r.available, () => false) : Promise.resolve(false));

/** Dictation for a message box: `toggle` starts recording, and stops it to hand the words to `onText`. */
export function useDictation(onText: (text: string) => void) {
  const [ready, setReady] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recording | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    void available().then((ok) => alive.current && setReady(ok));
    return () => {
      alive.current = false;
      rec.current?.cancel();
    };
  }, []);

  useEffect(() => {
    if (phase !== "recording") return;
    setSeconds(0);
    const t = setInterval(() => setSeconds((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const finish = useCallback(async () => {
    const current = rec.current;
    if (!current) return;
    rec.current = null;
    setPhase("transcribing");
    try {
      const { text } = await upload<{ text: string }>("/api/transcribe", await current.finish());
      if (!alive.current) return;
      if (text) onText(text);
      else setError("Heard nothing.");
    } catch (err) {
      if (alive.current) setError(err instanceof Error ? err.message : "Could not transcribe.");
    } finally {
      if (alive.current) setPhase("idle");
    }
  }, [onText]);

  useEffect(() => {
    if (phase === "recording" && seconds >= MAX_SECONDS) void finish();
  }, [phase, seconds, finish]);

  const toggle = async () => {
    if (phase === "transcribing") return;
    if (phase === "recording") return finish();
    setError(null);
    try {
      rec.current = await startRecording();
      setPhase("recording");
    } catch (err) {
      setError(micError(err));
    }
  };
  const cancel = () => {
    rec.current?.cancel();
    rec.current = null;
    setPhase("idle");
  };

  return { ready, phase, seconds, error, toggle, cancel };
}

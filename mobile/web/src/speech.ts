// The browser's own voice and ear, so the steward costs the server nothing: speechSynthesis reads a report aloud, and
// SpeechRecognition (Chrome, not every Android WebView) turns a spoken question into text. Where one is missing the
// callers hide its button instead of showing one that does nothing.

interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type RecognitionCtor = new () => Recognition;

const recognitionCtor = (): RecognitionCtor | null => {
  const w = globalThis as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export const canSpeak = (): boolean => typeof speechSynthesis !== "undefined" && typeof SpeechSynthesisUtterance !== "undefined";
export const canListen = (): boolean => recognitionCtor() !== null;

/** Reads `text` aloud, replacing what is being read; `onEnd` runs when it finishes or is cut. */
export function say(text: string, onEnd?: () => void): void {
  if (!canSpeak()) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = navigator.language || "en-US";
  u.onend = u.onerror = () => onEnd?.();
  speechSynthesis.speak(u);
}

/**
 * Reads `text` after whatever is being read, without cutting it off. `onBlocked` runs when the browser refuses because the page
 * has had no tap since it loaded (Chrome's rule for speech that nobody asked for just now).
 */
export function sayNext(text: string, onBlocked: () => void): void {
  if (!canSpeak()) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = navigator.language || "en-US";
  u.onerror = (e) => { if (e.error === "not-allowed") onBlocked(); };
  speechSynthesis.speak(u);
}

export function stopSpeaking(): void {
  if (canSpeak()) speechSynthesis.cancel();
}

/** Listens for one phrase. `onText` gets it, `onEnd` runs when listening stops (with an error text when it failed). Returns a stop function. */
export function listen(onText: (text: string) => void, onEnd: (error: string | null) => void): () => void {
  const Ctor = recognitionCtor();
  if (!Ctor) {
    onEnd("This browser cannot listen: use the microphone on the keyboard.");
    return () => {};
  }
  const rec = new Ctor();
  rec.lang = navigator.language || "en-US";
  rec.interimResults = false;
  rec.continuous = false;
  let error: string | null = null;
  rec.onresult = (e) => {
    const text = Array.from(e.results, (r) => r[0]?.transcript ?? "").join(" ").trim();
    if (text) onText(text);
  };
  rec.onerror = (e) => { error = e.error === "no-speech" || e.error === "aborted" ? null : e.error === "not-allowed" ? "The microphone is not allowed for this page." : `Could not listen (${e.error}).`; };
  rec.onend = () => onEnd(error);
  rec.start();
  return () => rec.stop();
}

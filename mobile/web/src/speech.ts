// The device's own voice, so the steward costs the server nothing. A browser reads with speechSynthesis; an Android WebView
// has none, so the app (android/.../Speech.java) offers the phone's TextToSpeech as `EmPiSpeech`. Where neither exists the
// callers hide their speaker button instead of showing one that does nothing.

interface NativeSpeech {
  state: () => string;
  speak: (text: string, lang: string, append: boolean, id: string) => void;
  stop: () => void;
}
const nativeVoice = (): NativeSpeech | null => {
  const app = (globalThis as { EmPiSpeech?: NativeSpeech }).EmPiSpeech;
  return typeof app?.speak === "function" && app.state() !== "unavailable" ? app : null;
};
// Typed here, not from the DOM lib, because the server's type check reads this file through its tests.
interface Utterance { lang: string; onend: (() => void) | null; onerror: ((e: { error?: string }) => void) | null }
interface Synth { speak: (u: Utterance) => void; cancel: () => void }
const env = globalThis as unknown as { speechSynthesis?: Synth; SpeechSynthesisUtterance?: new (text: string) => Utterance; navigator?: { language?: string } };
const browserVoice = (): boolean => env.speechSynthesis !== undefined && env.SpeechSynthesisUtterance !== undefined;
const language = (): string => env.navigator?.language || "en-US";

export const canSpeak = (): boolean => browserVoice() || nativeVoice() !== null;

// The app tells the page when each utterance ends or is cut; a listener per utterance id runs once.
const ends = new Map<string, () => void>();
let listening = false;
let counter = 0;
function nativeSay(text: string, append: boolean, onEnd?: () => void): void {
  const app = nativeVoice();
  if (!app) return;
  if (!listening) {
    listening = true;
    (globalThis as { addEventListener: (type: string, fn: (e: { detail?: { id?: string } }) => void) => void }).addEventListener("empi-speech", (e) => {
      const id = e.detail?.id ?? "";
      const done = ends.get(id);
      ends.delete(id);
      done?.();
    });
  }
  const id = `s${++counter}`;
  if (onEnd) ends.set(id, onEnd);
  app.speak(text, language(), append, id);
}

/** Reads `text` aloud, replacing what is being read; `onEnd` runs when it finishes or is cut. */
export function say(text: string, onEnd?: () => void): void {
  if (!browserVoice()) return nativeSay(text, false, onEnd);
  env.speechSynthesis!.cancel();
  const u = new env.SpeechSynthesisUtterance!(text);
  u.lang = language();
  u.onend = u.onerror = () => onEnd?.();
  env.speechSynthesis!.speak(u);
}

/**
 * Reads `text` after whatever is being read, without cutting it off. `onBlocked` runs when the browser refuses because the page
 * has had no tap since it loaded (Chrome's rule for speech that nobody asked for just now); the app has no such rule.
 */
export function sayNext(text: string, onBlocked: () => void): void {
  if (!browserVoice()) return nativeSay(text, true);
  const u = new env.SpeechSynthesisUtterance!(text);
  u.lang = language();
  u.onerror = (e) => { if (e.error === "not-allowed") onBlocked(); };
  env.speechSynthesis!.speak(u);
}

export function stopSpeaking(): void {
  if (browserVoice()) env.speechSynthesis!.cancel();
  else nativeVoice()?.stop();
}

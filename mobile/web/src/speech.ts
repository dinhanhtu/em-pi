// The browser's own voice, so the steward costs the server nothing: speechSynthesis reads a report aloud. Where it is missing
// the callers hide their speaker button instead of showing one that does nothing.

export const canSpeak = (): boolean => typeof speechSynthesis !== "undefined" && typeof SpeechSynthesisUtterance !== "undefined";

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

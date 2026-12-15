import { canSpeak } from "../speech.ts";
import { spokenText } from "../speechText.ts";
import { useSpeaker } from "./StewardTalk.tsx";

/** Reads one message aloud (its words, not its markdown); a second tap stops. Absent where the device has no voice. */
export function SpeakButton({ text }: { text: string }) {
  const { speaking, speak, toggle } = useSpeaker();
  const words = spokenText(text);
  if (!canSpeak() || !words) return null;
  return <button type="button" aria-pressed={speaking} aria-label={speaking ? "Stop reading this message" : "Read this message aloud"} data-track="Speak message" onClick={() => (speaking ? toggle(words) : speak(words))}>{speaking ? "Stop" : "Speak"}</button>;
}

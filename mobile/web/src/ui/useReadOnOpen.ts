import { useEffect, useRef } from "react";
import { canSpeak, say, stopSpeaking } from "../speech.ts";
import { spokenText } from "../speechText.ts";
import type { Entry } from "../types.ts";

/** Where the "read a pane's last message when I open it" choice is kept (on until a device turns it off). */
export const READ_OPEN_KEY = "pane-read-on-open";

/**
 * Reads the agent's last message once, when a pane's transcript has first loaded. Later messages are not read (that is what the
 * alerts are for), and leaving the pane stops only a reading this started, never an alert or a Speak the person began.
 */
export function useReadOnOpen(on: boolean, loaded: boolean, entries: Entry[]): void {
  const done = useRef(false);
  const reading = useRef(false);
  useEffect(() => {
    if (!on || !loaded || done.current || !canSpeak()) return;
    done.current = true;
    const last = [...entries].reverse().find((e) => e.kind === "assistant");
    const words = last ? spokenText(last.text) : "";
    if (!words) return;
    reading.current = true;
    say(words, () => { reading.current = false; });
  }, [on, loaded, entries]);
  useEffect(() => () => { if (reading.current) stopSpeaking(); }, []);
}

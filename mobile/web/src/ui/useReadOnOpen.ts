import { useEffect, useRef } from "react";
import { canSpeak, say, sayNext, stopSpeaking } from "../speech.ts";
import { newMessages, spokenText } from "../speechText.ts";
import type { Entry } from "../types.ts";

/** Where the "read a pane's last message when I open it, if it needs me" choice is kept (on until a device turns it off). */
export const READ_OPEN_KEY = "pane-read-on-open";
/** The same for the messages that arrive while the pane stays open. */
export const READ_NEW_KEY = "pane-read-new";

/**
 * Reads the agent's last message once, when a pane's transcript has first loaded. `on` is judged as the pane opens (the caller
 * passes whether the agent needs the person then): a pane that starts needing them while it is open is the alerts' to announce.
 * Later messages are not read, and leaving the pane stops only a reading this started, never an alert or a Speak the person began.
 */
export function useReadOnOpen(on: boolean, loaded: boolean, entries: Entry[]): void {
  const atOpen = useRef(on).current;
  const done = useRef(false);
  const reading = useRef(false);
  useEffect(() => {
    if (!atOpen || !loaded || done.current || !canSpeak()) return;
    done.current = true;
    const last = [...entries].reverse().find((e) => e.kind === "assistant");
    const words = last ? spokenText(last.text) : "";
    if (!words) return;
    reading.current = true;
    say(words, () => { reading.current = false; });
  }, [atOpen, loaded, entries]);
  useEffect(() => () => { if (reading.current) stopSpeaking(); }, []);
}

/** Reads each new agent message aloud, in turn, while a pane stays open: the ones after what was on screen when it loaded. */
export function useReadNew(on: boolean, loaded: boolean, entries: Entry[]): void {
  const tail = useRef<string | null | undefined>(undefined); // undefined: nothing seen yet
  const pending = useRef(0);
  useEffect(() => {
    if (!loaded) return;
    if (tail.current === undefined) {
      tail.current = entries[entries.length - 1]?.id ?? null; // what is there at the start is not new
      return;
    }
    const found = newMessages(entries, tail.current);
    tail.current = found.tail;
    if (!on || !canSpeak()) return;
    for (const text of found.texts) {
      pending.current++;
      sayNext(text, () => {}, () => { pending.current--; });
    }
  }, [on, loaded, entries]);
  useEffect(() => () => { if (pending.current > 0) stopSpeaking(); }, []);
}

import { useEffect } from "react";
import { setAlertBlocked, setAlertVoice, spokenAlert, useAlertBlocked, useAlertVoice } from "../alertSpeech.ts";
import { canSpeak, sayNext, stopSpeaking } from "../speech.ts";

const REPEAT_MS = 30_000; // the same sentence twice in a row is one event seen twice

/**
 * While the switch is on, reads each needs-you announcement aloud with the browser's own voice (Web Speech), taken from the
 * server's event stream, the same one the Android app shows as notifications. It works wherever this page is open and needs no push
 * permission. When the browser refuses to speak until the page is tapped once (`useAlertBlocked`), the next tap says what was missed.
 */
export function useAlertSpeech(): void {
  const on = useAlertVoice();
  useEffect(() => {
    if (!on || !canSpeak() || typeof EventSource === "undefined") return;
    const spoken = new Map<string, number>();
    let missed: string | null = null;
    const retry = () => {
      if (missed === null) return;
      const text = missed;
      missed = null;
      setAlertBlocked(false);
      sayNext(text, () => { missed = text; setAlertBlocked(true); });
    };
    addEventListener("pointerdown", retry);
    const source = new EventSource("/api/events");
    source.onmessage = (e) => {
      let text: string | null = null;
      try {
        text = spokenAlert(JSON.parse(e.data));
      } catch {}
      const now = Date.now();
      if (text === null || now - (spoken.get(text) ?? 0) < REPEAT_MS) return;
      spoken.set(text, now);
      sayNext(text, () => { missed = text; setAlertBlocked(true); });
    };
    return () => {
      source.close();
      removeEventListener("pointerdown", retry);
      stopSpeaking();
      setAlertBlocked(false);
    };
  }, [on]);
}

/** The switch for the steward's settings; turning it on says so aloud, which also gives the browser the tap it wants before it will talk. */
export function useAlertVoiceSwitch() {
  const on = useAlertVoice();
  return {
    on,
    blocked: useAlertBlocked(),
    set: (next: boolean) => {
      setAlertVoice(next);
      if (next) sayNext("Needs-you alerts will be read aloud.", () => {});
    },
  };
}

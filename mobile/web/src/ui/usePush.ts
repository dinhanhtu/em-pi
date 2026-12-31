import { useEffect, useState } from "react";
import { get } from "../api.ts";
import { androidNotify } from "../android.ts";
import { pushUnsupportedNote } from "../pushNote.ts";
import { currentSubscription, pushSupported as supported, PUSH_CHANGED, subscribePush, unsubscribePush } from "../pushSubscribe.ts";

const explainUnsupported = async (onMessage: (m: string | null) => void) => {
  const url = window.isSecureContext ? null : await get<{ url: string }>("/api/public-url").then((r) => r.url, () => null);
  onMessage(pushUnsupportedNote(window.isSecureContext, location.origin, url));
};

/** The notifications switch as a menu row: its words say what a tap does, and `toggle` does it (or says why this browser cannot). */
export function usePush(onMessage: (m: string | null) => void): { label: string; toggle: () => void } {
  const [on, setOn] = useState(false);
  // The app's WebView cannot receive web push: its switch flips the app's own notification connection instead.
  const app = androidNotify();
  const [appOn, setAppOn] = useState(false);

  useEffect(() => {
    let live = true;
    void app?.get().then((v) => live && setAppOn(v), () => {});
    return () => void (live = false);
  }, []);

  useEffect(() => {
    if (!supported || app) return;
    const look = () => currentSubscription().then((s) => setOn(!!s)).catch(() => {});
    void look();
    window.addEventListener(PUSH_CHANGED, look);
    return () => window.removeEventListener(PUSH_CHANGED, look);
  }, []);

  if (app) {
    return { label: appOn ? "Turn notifications off" : "Turn notifications on", toggle: () => { app.set(!appOn); setAppOn(!appOn); } };
  }
  if (!supported) return { label: "Notifications unsupported", toggle: () => void explainUnsupported(onMessage) };

  const toggle = async () => {
    onMessage(null);
    try {
      if (await currentSubscription()) await unsubscribePush();
      else onMessage(await subscribePush());
    } catch (err) {
      onMessage(`Notifications failed: ${(err as Error).message}`);
    }
  };
  return { label: on ? "Turn notifications off" : "Turn notifications on", toggle: () => void toggle() };
}

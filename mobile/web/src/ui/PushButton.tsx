import { useEffect, useState } from "react";
import { get } from "../api.ts";
import { androidNotify } from "../android.ts";
import { BellIcon } from "./icons.tsx";
import { pushUnsupportedNote } from "../pushNote.ts";
import { currentSubscription, pushSupported as supported, PUSH_CHANGED, subscribePush, unsubscribePush } from "../pushSubscribe.ts";

const explainUnsupported = async (onMessage: (m: string | null) => void) => {
  const url = window.isSecureContext ? null : await get<{ url: string }>("/api/public-url").then((r) => r.url, () => null);
  onMessage(pushUnsupportedNote(window.isSecureContext, location.origin, url));
};

export function PushButton({ onMessage }: { onMessage: (m: string | null) => void }) {
  const [on, setOn] = useState(false);
  // The app's WebView cannot receive web push: its bell flips the app's own notification connection instead.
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
    return (
      <button className="icon-btn" aria-label={appOn ? "Turn notifications off" : "Turn notifications on"} aria-pressed={appOn} onClick={() => { app.set(!appOn); setAppOn(!appOn); }}>
        <BellIcon on={appOn} />
      </button>
    );
  }

  if (!supported) {
    return (
      <button className="icon-btn" aria-label="Notifications unsupported" onClick={() => void explainUnsupported(onMessage)}>
        <BellIcon on={false} />
      </button>
    );
  }

  const toggle = async () => {
    onMessage(null);
    try {
      if (await currentSubscription()) await unsubscribePush();
      else onMessage(await subscribePush());
    } catch (err) {
      onMessage(`Notifications failed: ${(err as Error).message}`);
    }
  };

  return (
    <button className="icon-btn" aria-label={on ? "Turn notifications off" : "Turn notifications on"} aria-pressed={on} onClick={toggle}>
      <BellIcon on={on} />
    </button>
  );
}

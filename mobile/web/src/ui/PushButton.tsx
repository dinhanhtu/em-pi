import { useEffect, useState } from "react";
import { get, post } from "../api.ts";
import { androidNotify } from "../android.ts";
import { BellIcon } from "./icons.tsx";
import { pushUnsupportedNote } from "../pushNote.ts";

const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const explainUnsupported = async (onMessage: (m: string | null) => void) => {
  const url = window.isSecureContext ? null : await get<{ url: string }>("/api/public-url").then((r) => r.url, () => null);
  onMessage(pushUnsupportedNote(window.isSecureContext, location.origin, url));
};

const keyBytes = (b64: string): Uint8Array<ArrayBuffer> => {
  const raw = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

async function current() {
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

export function PushButton({ onMessage }: { onMessage: (m: string | null) => void }) {
  const [on, setOn] = useState(false);
  // The app's WebView cannot receive web push: its bell flips the app's own notification connection instead.
  const app = androidNotify();
  const [appOn, setAppOn] = useState(app?.on ?? false);

  useEffect(() => {
    if (!supported || app) return;
    current().then((s) => setOn(!!s)).catch(() => {});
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
      const existing = await current();
      if (existing) {
        await post("/api/push/unsubscribe", { endpoint: existing.endpoint });
        await existing.unsubscribe();
        setOn(false);
        return;
      }
      if ((await Notification.requestPermission()) !== "granted") {
        return onMessage(
          Notification.permission === "denied"
            ? "Notifications are blocked for this site. In the browser menu open Site permissions, allow Notifications for this address, then tap the bell again."
            : "The permission prompt was dismissed. Tap the bell again and choose Allow.",
        );
      }
      const { publicKey } = await get<{ publicKey: string }>("/api/push/key");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
      try {
        await post("/api/push/subscribe", sub.toJSON());
        setOn(true);
      } catch (err) {
        await sub.unsubscribe();
        throw err;
      }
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

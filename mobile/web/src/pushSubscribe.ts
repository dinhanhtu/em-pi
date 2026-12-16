// Subscribing this browser to web push: the bell in the top bar and the "Turn on" button in Devices share it.
import { get, post } from "./api.ts";

export const pushSupported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** Tells the bell (which only looks at mount) that this browser's subscription changed. */
export const PUSH_CHANGED = "empi-push-changed";

const keyBytes = (b64: string): Uint8Array<ArrayBuffer> => {
  const raw = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export async function currentSubscription() {
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

/** Subscribes this browser. A message to show the person when permission is refused, else null; other failures throw. */
export async function subscribePush(): Promise<string | null> {
  if ((await Notification.requestPermission()) !== "granted") {
    return Notification.permission === "denied"
      ? "Notifications are blocked for this site. In the browser menu open Site permissions, allow Notifications for this address, then tap the bell again."
      : "The permission prompt was dismissed. Tap the bell again and choose Allow.";
  }
  const { publicKey } = await get<{ publicKey: string }>("/api/push/key");
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  try {
    await post("/api/push/subscribe", sub.toJSON());
  } catch (err) {
    await sub.unsubscribe();
    throw err;
  }
  window.dispatchEvent(new Event(PUSH_CHANGED));
  return null;
}

export async function unsubscribePush(): Promise<void> {
  const existing = await currentSubscription();
  if (!existing) return;
  await post("/api/push/unsubscribe", { endpoint: existing.endpoint });
  await existing.unsubscribe();
  window.dispatchEvent(new Event(PUSH_CHANGED));
}

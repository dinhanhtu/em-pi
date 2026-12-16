import type { NotifyPrefs } from "./types.ts";

// The Android app's notification switch. Only the app's WebView has `EmPiAndroid.setNotifications`; a browser does not.

interface Env {
  EmPiAndroid?: { notificationsOn?: () => boolean; setNotifications?: (on: boolean) => void; notifyPrefs?: () => string; setNotifyPrefs?: (json: string) => void; sharedPending?: () => string; clearShared?: () => void };
}

export interface AndroidNotify {
  on: boolean;
  set: (on: boolean) => void;
}

/** The switch when running inside the Android app, else null. */
export function androidNotify(env: Env = globalThis as Env): AndroidNotify | null {
  const app = env.EmPiAndroid;
  if (typeof app?.setNotifications !== "function" || typeof app.notificationsOn !== "function") return null;
  return { on: app.notificationsOn(), set: (on) => app.setNotifications!(on) };
}

/** Which kinds this app shows and its quiet hours, kept in the app and applied there. Null in a browser and in an app too old to hold them. */
export function androidPrefs(env: Env = globalThis as Env): { get: () => NotifyPrefs; set: (p: NotifyPrefs) => void } | null {
  const app = env.EmPiAndroid;
  if (typeof app?.notifyPrefs !== "function" || typeof app.setNotifyPrefs !== "function") return null;
  return {
    get: () => {
      try {
        const saved: unknown = JSON.parse(app.notifyPrefs!() || "null");
        return typeof saved === "object" && saved !== null ? { finish: true, needs: true, idle: true, quiet: null, ...saved } : { finish: true, needs: true, idle: true, quiet: null };
      } catch {
        return { finish: true, needs: true, idle: true, quiet: null };
      }
    },
    set: (p) => app.setNotifyPrefs!(JSON.stringify(p)),
  };
}

/** What another app shared to the Android app: pictures (served by the app under `url`) and text. */
export interface Shared {
  text: string;
  files: { url: string; type: string }[];
}

/** The app's JSON for a share, or null when it holds nothing usable. Only app-served picture URLs are kept. */
export function parseShared(json: string): Shared | null {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (typeof raw !== "object" || raw === null) return null;
  const text = "text" in raw && typeof raw.text === "string" ? raw.text : "";
  const list = "files" in raw && Array.isArray(raw.files) ? raw.files : [];
  const files: Shared["files"] = [];
  for (const f of list) {
    if (typeof f !== "object" || f === null || !("url" in f) || !("type" in f)) continue;
    if (typeof f.url === "string" && f.url.startsWith("/__shared/") && typeof f.type === "string" && f.type.startsWith("image/")) files.push({ url: f.url, type: f.type });
  }
  return text || files.length ? { text, files } : null;
}

/** What was shared to the app and is still waiting for a pane, or null (also in a browser, or in an app without the feature). */
export function androidShared(env: Env = globalThis as Env): Shared | null {
  const json = env.EmPiAndroid?.sharedPending?.();
  return json ? parseShared(json) : null;
}

/** Tells the app it may delete the shared copies. */
export function clearShared(env: Env = globalThis as Env): void {
  env.EmPiAndroid?.clearShared?.();
}

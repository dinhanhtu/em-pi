import { appBridge } from "./appBridge.ts";
import type { NotifyPrefs } from "./types.ts";

// The Android app's notification switch, its notification choices and what other apps shared to it. They come from the app
// over its message channel (appBridge.ts), which only exists inside the app's WebView; a browser has none.

type Env = Parameters<typeof appBridge>[0];

export interface AndroidNotify {
  get: () => Promise<boolean>;
  set: (on: boolean) => void;
}

/** The switch when running inside the Android app, else null. */
export function androidNotify(env?: Env): AndroidNotify | null {
  const app = appBridge(env);
  return app && { get: () => app.call<boolean>("notify.get"), set: (on) => app.send("notify.set", on) };
}

const DEFAULT_PREFS: NotifyPrefs = { finish: true, needs: true, idle: true, quiet: null };

/** Which kinds this app shows and its quiet hours, kept in the app and applied there. Null in a browser. */
export function androidPrefs(env?: Env): { get: () => Promise<NotifyPrefs>; set: (p: NotifyPrefs) => void } | null {
  const app = appBridge(env);
  if (!app) return null;
  return {
    get: async () => {
      try {
        const saved: unknown = JSON.parse((await app.call<string>("prefs.get")) || "null");
        return typeof saved === "object" && saved !== null ? { ...DEFAULT_PREFS, ...saved } : { ...DEFAULT_PREFS };
      } catch {
        return { ...DEFAULT_PREFS };
      }
    },
    set: (p) => app.send("prefs.set", JSON.stringify(p)),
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

/** What was shared to the app and is still waiting for a pane, or null (also in a browser). */
export async function androidShared(env?: Env): Promise<Shared | null> {
  const app = appBridge(env);
  if (!app) return null;
  try {
    const json = await app.call<string>("shared.pending");
    return json ? parseShared(json) : null;
  } catch {
    return null;
  }
}

/** Tells the app it may delete the shared copies. */
export function clearShared(env?: Env): void {
  appBridge(env)?.send("shared.clear");
}

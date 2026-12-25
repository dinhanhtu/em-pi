// The web side of the VI button: which projects show their replies in Vietnamese, and the call
// that translates one. The prefs are fetched once per visit and held here, so opening a pane and
// coming back does not re-ask the server. viOn is the whole decision: a project not in the list
// keeps English, the default.

import { get, post } from "./api.ts";

export interface TranslatePrefs {
  vi: string[];
  words: Record<string, string[]>;
}

export function viOn(prefs: TranslatePrefs | null, project: string): boolean {
  return !!prefs && prefs.vi.includes(project);
}

let cached: TranslatePrefs | null = null;

/** what the last fetch left, or null before the first one lands */
export function cachedPrefs(): TranslatePrefs | null {
  return cached;
}

export async function fetchPrefs(refresh = false): Promise<TranslatePrefs> {
  if (!cached || refresh) cached = await get<TranslatePrefs>("/api/translate/settings");
  return cached;
}

export async function setProjectPrefs(project: string, on: boolean, words?: string[]): Promise<TranslatePrefs> {
  cached = await post<TranslatePrefs>("/api/translate/settings", { project, on, words });
  return cached;
}

/** One message in Vietnamese, or null when the helper is down — the caller keeps the English words. */
export async function translateText(text: string, project: string): Promise<string | null> {
  if (!text.trim()) return null;
  try {
    return (await post<{ vi?: string }>("/api/translate", { text, project })).vi ?? null;
  } catch {
    return null;
  }
}

/** What a transcript needs to show the VI/EN foot button: the project, whether it is on, and the flip. */
export interface ViCtl {
  project: string;
  on: boolean;
  toggle: () => void;
}

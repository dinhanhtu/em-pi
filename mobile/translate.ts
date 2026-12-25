// Translate a pane's last reply into Vietnamese through the wording reply-helper (the same
// :9322 companion the browser assistants use). Which projects show Vietnamese and the words a
// project keeps in English live in ~/.config/em-pi/translate.json, so every device agrees and a
// project with special terms (voice-os, phisio) reads the way its owner wants. Default English:
// a project only translates after its card's VI button was pressed once.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";

export const HELPER_URL = process.env.EM_REPLY_HELPER_URL ?? "http://127.0.0.1:9322";
export const REPLY_CHARS = 4000; // the same cap last-reply.ts puts on a reply
export const HELP_TIMEOUT_MS = 12000; // a helper round trip is a model call; past this the card stays English

export interface TranslatePrefs {
  /** project names whose replies show in Vietnamese */
  vi: string[];
  /** words a project keeps in English on top of code, paths and numbers */
  words: Record<string, string[]>;
}

export interface TranslateDeps {
  fetchFn?: typeof fetch;
  helper?: string;
  file?: string;
}

export function prefsFile(deps: TranslateDeps = {}): string {
  return deps.file ?? join(CONFIG_DIR, "translate.json");
}

export function loadPrefs(deps: TranslateDeps = {}): TranslatePrefs {
  try {
    const raw = JSON.parse(readFileSync(prefsFile(deps), "utf8")) as Partial<TranslatePrefs>;
    const vi = Array.isArray(raw.vi) ? raw.vi.filter((s): s is string => typeof s === "string") : [];
    const words: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(raw.words ?? {})) if (Array.isArray(v)) words[k] = v.filter((s): s is string => typeof s === "string");
    return { vi, words };
  } catch {
    return { vi: [], words: {} }; // missing or corrupt: English everywhere, rewritten on the next tap
  }
}

/** on=false drops the project; words=[] keeps the project but restores the bare glossary. */
export function savePrefs(project: string, on: boolean, words: string[] | undefined, deps: TranslateDeps = {}): TranslatePrefs {
  const p = loadPrefs(deps);
  p.vi = on ? [...new Set([...p.vi, project])] : p.vi.filter((x) => x !== project);
  if (words) p.words[project] = [...new Set(words.map((w) => w.trim()).filter(Boolean))].slice(0, 40);
  const file = prefsFile(deps);
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(p));
  renameSync(tmp, file);
  return p;
}

/** system prompt: translate, keep code verbatim, keep the project's special words. */
export function translateMessages(text: string, words: string[]): { role: string; content: string }[] {
  const keep = words.length ? ` Keep these words exactly as written: ${words.join(", ")}.` : "";
  return [
    { role: "system", content: `Translate an AI coding agent's reply into Vietnamese for its owner. Keep code, file paths, commands, numbers and names verbatim, never translate them.${keep} Reply with only the translation, no quotes or notes.` },
    { role: "user", content: text },
  ];
}

// one translation per reply text; a poll that re-renders the same reply must not re-bill the helper
const cache = new Map<string, string>();
const CACHE_CAP = 64;
const cacheKey = (text: string, project: string, words: string[]) => `${project}\u0000${words.join(",")}\u0000${text.length}\u0000${fnv(text)}`;
function fnv(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

export async function translateReply(text: string, project: string, deps: TranslateDeps = {}): Promise<{ vi?: string; error?: string; status: number }> {
  const clean = text.trim().slice(0, REPLY_CHARS);
  if (!clean) return { error: "There is no reply to translate.", status: 400 };
  const words = loadPrefs(deps).words[project] ?? [];
  const key = cacheKey(clean, project, words);
  const hit = cache.get(key);
  if (hit) return { vi: hit, status: 200 };
  const abort = AbortSignal.timeout(HELP_TIMEOUT_MS);
  try {
    const call = deps.fetchFn ?? fetch;
    const res = await call(`${deps.helper ?? HELPER_URL}/complete`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ messages: translateMessages(clean, words) }),
      signal: abort,
    });
    if (!res.ok) return { error: `translation helper answered ${res.status}`, status: 502 };
    const body = (await res.json().catch(() => null)) as { content?: unknown } | null;
    const vi = typeof body?.content === "string" ? body.content.trim() : "";
    if (!vi) return { error: "the translation helper returned nothing", status: 502 };
    if (cache.size >= CACHE_CAP) cache.delete(cache.keys().next().value as string);
    cache.set(key, vi);
    return { vi, status: 200 };
  } catch (e) {
    const why = abort.aborted || (e as Error)?.name === "AbortError" ? "timed out" : "is not running";
    return { error: `the translation helper ${why}`, status: 502 };
  }
}

export function __clearTranslateCache(): void {
  cache.clear();
}

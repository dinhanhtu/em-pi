// Wording in the text client: Ctrl-T in the message box offers the phone's tone menu as one row, and the draft is reworded
// through the same POST /api/wording the phone's button uses. Pure state and a key machine; app.ts owns the box.

import { DEFAULT_TONE, TONES, type Tone, type WordingIssue } from "../web/src/wordingTones.ts";
import { clip } from "./term.ts";
import type { Api } from "./api.ts";

export const WORDING_KEY = "ctrl-t";

export interface WordingPick {
  /** Enter repeats this one: the tone used last. */
  last: Tone;
  /** The text before the last rewrite, while the box still holds that rewrite. */
  undo?: string;
}

export type WordingStep = "stay" | "cancel" | "undo" | { tone: Tone };

export const newPick = (last: Tone = DEFAULT_TONE, undo?: string): WordingPick => ({ last, undo });

/** One key at the tone row: a digit picks that tone, Enter the last one, u puts the original back, Esc leaves the draft alone. */
export function pickKey(p: WordingPick, k: string): WordingStep {
  if (k === "esc") return "cancel";
  if (k === "enter") return { tone: p.last };
  if (k === "u" && p.undo !== undefined) return "undo";
  const tone = /^[1-9]$/.test(k) ? TONES[Number(k) - 1] : undefined;
  return tone ? { tone } : "stay";
}

/** Two rows, so all nine tones fit an 80-column terminal. */
export const pickRows = (): string[] => {
  const row = (from: number, to: number) => TONES.slice(from, to).map((t, i) => `${from + i + 1} ${t}`).join("  ");
  return [`Wording \u203a ${row(0, 5)}`, `         ${row(5, 9)}`];
};

export const pickHint = (p: WordingPick): string => `1-9 tone \u00b7 Enter ${p.last}${p.undo !== undefined ? " \u00b7 u undo" : ""} \u00b7 Esc cancel`;

/** The draft reworded in `tone`; the server's reason (helper down, nothing to reword) is thrown. */
export async function rewordText(api: Api, text: string, tone: Tone): Promise<string> {
  const r = await api.post<{ text?: string }>("/api/wording", { text, tone });
  if (!r.text) throw new Error("The wording helper returned nothing.");
  return r.text;
}

// Ctrl-G in the message box lists what `wording --check` finds in the draft, one row an issue; a digit puts that fix in.

export const CHECK_KEY = "ctrl-g";
/** Rows shown at once: the next issue takes a row as soon as one is fixed. */
export const CHECK_ROWS = 5;

export type CheckStep = "stay" | "close" | { apply: number };

/** One key at the issue rows: a digit applies that row's fix, Esc leaves the draft alone. */
export function checkKey(shown: number, k: string): CheckStep {
  if (k === "esc") return "close";
  const n = /^[1-9]$/.test(k) ? Number(k) : 0;
  return n >= 1 && n <= shown ? { apply: n - 1 } : "stay";
}

/** `text` with the first occurrence of the issue's words replaced; null when they are no longer in it. */
export function applyIssue(text: string, i: WordingIssue): string | null {
  const at = text.indexOf(i.original);
  return at < 0 ? null : text.slice(0, at) + i.suggestion + text.slice(at + i.original.length);
}

/** What is still worth showing once the draft is `text`: issues whose words are still in it. */
export const stillThere = (issues: WordingIssue[], text: string): WordingIssue[] => issues.filter((i) => text.includes(i.original));

/** The first CHECK_ROWS issues, "1 spelling teh → the (Spelling)", cut to `w` columns; more than that is said in the last row. */
export function checkRows(issues: WordingIssue[], w: number): string[] {
  const one = (s: string) => s.replace(/\s+/g, " ");
  const rows = issues.slice(0, CHECK_ROWS).map((i, n) => clip(`${n + 1} ${i.severity || "issue"}  ${one(i.original)} \u2192 ${one(i.suggestion)}${i.reason && i.reason.toLowerCase() !== i.severity.toLowerCase() ? `  (${one(i.reason)})` : ""}`, w));
  if (issues.length > CHECK_ROWS) rows[CHECK_ROWS - 1] = clip(`${rows[CHECK_ROWS - 1]!.trimEnd()}  +${issues.length - CHECK_ROWS}`, w);
  return rows;
}

export const checkHint = (shown: number): string => `${shown > 1 ? `1-${shown}` : "1"} put that fix in \u00b7 Esc close`;

/** The draft's issues from the server, in the order they stand in the text; the server's reason (helper down) is thrown. */
export async function checkText(api: Api, text: string): Promise<WordingIssue[]> {
  const r = await api.post<{ issues?: WordingIssue[] }>("/api/wording/check", { text });
  return r.issues ?? [];
}

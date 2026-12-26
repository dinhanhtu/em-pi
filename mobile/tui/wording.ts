// Wording in the text client: Ctrl-T in the message box offers the phone's tone menu as one row, and the draft is reworded
// through the same POST /api/wording the phone's button uses. Pure state and a key machine; app.ts owns the box.

import { DEFAULT_TONE, TONES, type Tone } from "../web/src/wordingTones.ts";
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

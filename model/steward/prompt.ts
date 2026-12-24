// The model's whole input, built in one place so training and serving show it the same text. About 1500 tokens at most:
// a small model has no room to read more, and the cut keeps the end of the screen, where the question is.

import type { Entry } from "../catalog/entry.ts";
import type { PanePic, World } from "./decision.ts";
import { indexOf, retrieve, type Index } from "./retrieve.ts";

const MAX_CHARS = 5200; // about 1500 tokens
const SCREEN_CHARS = 1400;
// What the model reads last; it writes the decision straight after it.
export const END = "\nDECISION\n";
const MESSAGE_CHARS = 600; // a message longer than this is a paste, and must not push the pane list out
const PROMPT_CHARS = 80;
// A message that points at a pane without naming it ("answer it", "what is it asking") is read against the pane that needs you.
const POINTS = /\b(it|this|that|asking|asks|answer|reply|approve|yes|no|why|stuck|waiting)\b|\b(đó|này|nó|hỏi|trả lời|duyệt)\b/i;

const line = (p: PanePic): string => `${p.id} ${p.project} ${p.agent} ${p.status} | ${p.prompt.replace(/\s+/g, " ").slice(0, PROMPT_CHARS)}`;
const entryLine = (e: Entry): string => `${e.id}${e.args.length ? ` (${e.args.map((a) => a.name + (a.optional ? "?" : "")).join(", ")})` : ""}: ${e.desc}`;

/** The pane whose screen the message is about: the only one asking, else none. */
export function focusPane(message: string, w: World): PanePic | null {
  if (!POINTS.test(message)) return null;
  const asking = w.panes.filter((p) => p.status === "attention");
  return asking.length === 1 ? asking[0]! : null;
}

/** The prompt, and the candidates it shows. A decoder limits the answer to these, because the model is only taught to name what it was shown.
 * `must` is for training only: the right entry is shown even when retrieval missed it, so the model learns to read candidates and is never taught to name one it was not shown. */
export function buildShown(message: string, w: World, ix: Index = indexOf(w.catalog), must?: Entry): { prompt: string; shown: Entry[] } {
  const focus = focusPane(message, w);
  const screen = focus?.screen ? `SCREEN ${focus.id}\n${focus.screen.slice(-SCREEN_CHARS)}\n` : "";
  const head = `MESSAGE\n${message.trim().slice(0, MESSAGE_CHARS)}\nPANES\n${w.panes.map(line).join("\n") || "none"}\nPROJECTS\n${w.projects.join(" ") || "none"}\n${w.docs.length ? `DOCS\n${w.docs.join(" | ")}\n` : ""}${screen}CANDIDATES\n`;
  const found = retrieve(ix, message);
  const shown = must && !found.some((e) => e.id === must.id) ? [must, ...found.slice(0, 4)] : found;
  const lines = shown.map(entryLine);
  // Drop whole candidates from the end before the budget is passed; a cut description misleads more than a missing one.
  while (lines.length > 0 && head.length + lines.join("\n").length > MAX_CHARS - END.length) {
    lines.pop();
    shown.pop();
  }
  return { prompt: `${head}${lines.join("\n")}`.slice(0, MAX_CHARS - END.length) + END, shown };
}

export const buildPrompt = (message: string, w: World, ix?: Index, must?: Entry): string => buildShown(message, w, ix, must).prompt;

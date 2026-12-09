// "Later" in the text client: a message for the agent in the open pane, typed in by the server once its time has come and the agent
// is idle (POST /api/panes/:id/queue), as the phone's Later button does. Two lines are typed: the message, then when.

import { nextClock } from "../web/src/queueTime.ts";

export interface Later {
  /** The message is typed first, then the time. */
  stage: "text" | "when";
  text: string;
  when: string;
}

export const startLater = (text = "", when = ""): Later => ({ stage: "text", text, when });

const MAX_MINUTES = 8 * 24 * 60;

/** The `at` (ms) for what was typed: "" or "idle" is as soon as the agent is idle (undefined); "30m", "2h", "09:30" a time; null for anything else. */
export function whenOf(input: string, now = Date.now()): number | undefined | null {
  const s = input.trim().toLowerCase();
  if (s === "" || s === "idle") return undefined;
  const span = /^(\d{1,4})\s*(m|h)$/.exec(s);
  if (span) {
    const minutes = Number(span[1]) * (span[2] === "h" ? 60 : 1);
    return minutes >= 1 && minutes <= MAX_MINUTES ? now + minutes * 60_000 : null;
  }
  return nextClock(s.length === 4 && s[1] === ":" ? `0${s}` : s, new Date(now));
}

/** The line under the pane while it is typed. */
export const laterPrompt = (l: Later): string => (l.stage === "text" ? `Later \u203a ${l.text}` : `When (Enter: when idle \u00b7 30m \u00b7 2h \u00b7 09:30) \u203a ${l.when}`);

export type LaterStep = "typing" | "cancel" | "bad" | { text: string; at: number | undefined };

/** One key at the Later prompt: edits what is typed, or finishes it. "bad" is a time that is not understood: the prompt stays open. */
export function laterKey(l: Later, k: string, now = Date.now()): LaterStep {
  if (k === "esc") return "cancel";
  if (k === "enter") {
    if (l.stage === "text") {
      if (l.text.trim() === "") return "cancel";
      l.stage = "when";
      return "typing";
    }
    const at = whenOf(l.when, now);
    return at === null ? "bad" : { text: l.text.trim(), at };
  }
  const field = l.stage;
  if (k === "backspace") l[field] = [...l[field]].slice(0, -1).join("");
  else if ([...k].length === 1) l[field] += k;
  return "typing";
}

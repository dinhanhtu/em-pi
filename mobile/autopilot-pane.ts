// What autopilot last did in a pane, for the pane card. The pane list polls every few seconds, so the log is read once per
// short interval and indexed by pane, not once per pane.

import { autopilotLog, type AutopilotEntry } from "./autopilot.ts";

const TTL_MS = 2_000;
/** An older entry is history (the log has it), not what the card is showing now. */
export const SHOWN_MS = 60 * 60_000;

export type PaneAutopilot = Pick<AutopilotEntry, "at" | "action" | "answer" | "why">;

let cached: { at: number; byPane: Map<string, AutopilotEntry> } | null = null;

export function lastAutopilot(paneId: string, now = Date.now(), recent: () => AutopilotEntry[] = () => autopilotLog().recent(100)): PaneAutopilot | null {
  if (!cached || now - cached.at >= TTL_MS) {
    const byPane = new Map<string, AutopilotEntry>();
    for (const e of recent()) if (e.source === "pane" && !byPane.has(e.id)) byPane.set(e.id, e); // newest first
    cached = { at: now, byPane };
  }
  const e = cached.byPane.get(paneId);
  return e && now - e.at < SHOWN_MS ? { at: e.at, action: e.action, ...(e.answer && { answer: e.answer }), why: e.why } : null;
}

let waitSource: (paneId: string) => number | null = () => null;

/** The watch says how long a pane's question has left before autopilot looks at it; the snapshot asks through here. */
export const setAnswersIn = (fn: (paneId: string) => number | null): void => void (waitSource = fn);
export const answersIn = (paneId: string): number | null => waitSource(paneId);

/** Forgets the index, so a test sees its own log. */
export const resetLastAutopilot = (): void => void (cached = null);

import type { Pane } from "./types.ts";

/** The line on a pane card for what autopilot last did there. */
export function autopilotText(a: NonNullable<Pane["autopilot"]>): string {
  if (a.action === "answered") return `Autopilot answered: ${a.answer ?? ""}`;
  return a.action === "left" ? `Autopilot left it for you: ${a.why}` : "Autopilot: no longer waiting for you";
}

/** The line for a question autopilot gives a person the wait on first; `s` seconds are left. */
export const autopilotWaitText = (s: number): string =>
  s === 0 ? "Autopilot is looking at it" : `Autopilot answers in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} unless you do`;

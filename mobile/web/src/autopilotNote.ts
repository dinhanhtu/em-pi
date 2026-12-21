import type { Pane } from "./types.ts";

/** The line on a pane card for what autopilot last did there. */
export function autopilotText(a: NonNullable<Pane["autopilot"]>): string {
  if (a.action === "answered") return `Autopilot answered: ${a.answer ?? ""}`;
  return a.action === "left" ? `Autopilot left it for you: ${a.why}` : "Autopilot: no longer waiting for you";
}

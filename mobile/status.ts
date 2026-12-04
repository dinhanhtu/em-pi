// Heuristic pane status from visible output. Not authoritative: it reads the
// last lines for a question the agent is waiting on.

export type PaneStatus = "attention" | "working" | "idle";

const ASKING = [
  /\(y\/n\)/i,
  /\[y\/n\]/i,
  /\by\/n\b/i,
  /do you want to (proceed|continue|allow|make|run|apply)/i,
  /allow (this|once|always|the)\b/i,
  /\bapprove\b.*\?/i,
  /needs? (your )?(permission|approval|input)/i,
  /waiting for (your )?(input|approval|confirmation|response)/i,
  /press enter to (continue|confirm)/i,
];

const YES_NO = [/\(y\/n\)/i, /\[y\/n\]/i, /\by\/n\b/i];

const TAIL_LINES = 8;

/** Whether the screen ends in a question a bare y or n answers (not a numbered menu, which needs the arrow keys). */
export function wantsYesNo(text: string): boolean {
  const tail = text.split("\n").map((l) => l.trim()).filter(Boolean).slice(-TAIL_LINES).join("\n");
  return YES_NO.some((re) => re.test(tail));
}

/** An open ask form needs you whatever the screen is doing; otherwise output still changing means working, and quiet output ending in a question means the agent needs you. */
export function inferStatus(text: string, busy: boolean, asking = false): PaneStatus {
  if (asking) return "attention";
  if (busy) return "working";
  const tail = text.split("\n").map((l) => l.trim()).filter(Boolean).slice(-TAIL_LINES).join("\n");
  return ASKING.some((re) => re.test(tail)) ? "attention" : "idle";
}

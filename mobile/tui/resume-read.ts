// `R` inside an open session transcript: the phone's Resume button in the transcript header (ui/ResumeButton.tsx), which asks
// once, starts the session in a new window on the computer and opens that pane. The server puts it in a rex block (`rx:` id) unless
// rex is off, so the pane that opens is typed into with the message box and Keys, not a terminal. The Sessions list already had R;
// this saves leaving the transcript just read, and lands in the new pane as the phone does instead of on the Panes list.

import type { Pane, SessionRow } from "../web/src/types.ts";
import { projectOf } from "../web/src/logic.ts";

/** A pane's own transcript (back is the pane) is already running, and a sub-agent's (back is its parent's transcript) is no session to start: the phone shows no Resume there either. */
export const canResume = (back: { k: string } | undefined): boolean => back?.k !== "pane" && back?.k !== "read";

export const resumePath = (id: string): string => `/api/sessions/${encodeURIComponent(id)}/resume`;

/** The confirmation line. The same agent already running in that folder is named, as the phone's notice does, since resuming starts a second one beside it. */
export function resumeAsk(label: string, session: Pick<SessionRow, "agent" | "project"> | undefined, panes: Pane[]): string {
  if (!session) return `Resume "${label}"? (y/n)`;
  const running = panes.find((p) => p.agent === session.agent && projectOf(p.cwd) === session.project);
  return running
    ? `${session.agent} already runs in ${running.paneId}. Resume "${label}" in another pane? (y/n)`
    : `Resume "${label}" in ${session.agent}? (y/n)`;
}

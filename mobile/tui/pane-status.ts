// What the phone's status bar above an open agent pane says (PaneStatusBar), in the open pane's title: working, needs you or idle, and
// for how long. A rex `rx:` pane's screen is only its log, so the person otherwise had to go back to the list to see whether the agent
// still works. The list row already carries the same facts, and the pane list is polled while a pane is open.

import type { Pane } from "../web/src/types.ts";
import { STATUS_LABEL } from "../web/src/logic.ts";
import { statusHint } from "../web/src/statusHint.ts";
import { t } from "./theme.ts";

const TONE = { attention: t.red, working: t.orange, idle: t.green } as const;

/** The words after the title, with their separator (empty for a pane with no agent: a shell has no status to speak of). */
export function statusNote(p: Pane | undefined): string {
  if (!p?.agent) return "";
  const hint = statusHint(p.status, p.lastChange ?? null, p.runStart);
  return ` ${t.muted("·")} ${TONE[p.status](STATUS_LABEL[p.status])}${hint ? t.muted(` · ${hint}`) : ""}`;
}

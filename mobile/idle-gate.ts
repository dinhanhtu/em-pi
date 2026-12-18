// A command typed into an agent that is working would be queued behind its run, and one typed while it asks something
// would answer it: commands the phone types on its own (account detection, compact) go only to an idle pane.

import { outputWatch } from "./busy.ts";
import { stripComposer } from "./composer.ts";
import { captureTarget } from "./detect.ts";
import { sessionForPane } from "./pane-session.ts";
import { agentBusy, paneStatus } from "./pane-status.ts";
import type { Failure, Resolved } from "./screen.ts";
import { capturePane } from "./panes.ts";

/** null when the agent in the pane is idle, else why not (409). */
export async function notIdle(r: Resolved): Promise<Failure | null> {
  // omp's session log is awaited, not the list's background lookup: without it a working omp whose screen has not changed yet reads as idle.
  const file = r.target ? ((await sessionForPane(r.pane, r.target))?.file ?? null) : null;
  const watched = stripComposer(r.target ? await captureTarget(r.target, 20) : await capturePane(r.paneId, 20));
  const working = agentBusy(r.agent, outputWatch.note(r.paneId, watched, Date.now()).busy, file, watched);
  const status = paneStatus(r.agent, watched, working, file);
  return status === "idle" ? null : { ok: false, error: `${r.agent ?? "The agent"} is ${status === "attention" ? "waiting for you" : "working"}: try again when it is idle.`, status: 409 };
}

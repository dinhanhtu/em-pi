// omp /collab trigger: inject the slash command and surface the printed link.

import { captureTarget, extractCollabLink, resolveOmpTargets, sendCommand } from "./detect.ts";
import { listPanes } from "./tmux.ts";

export const collabLinks = new Map<string, string>();

export type CollabMode = "collab" | "collab-view" | "collab-stop";

export async function triggerCollab(paneId: string, mode: CollabMode): Promise<{ ok: boolean; link?: string; error?: string }> {
  const panes = await listPanes();
  const pane = panes.find((p) => p.paneId === paneId);
  if (!pane) return { ok: false, error: "Pane no longer exists." };
  const targets = await resolveOmpTargets(panes);
  const target = targets.get(paneId);
  if (!target) {
    return {
      ok: false,
      error:
        pane.command === "nvim"
          ? "No omp process found in this pane's nvim terminals."
          : "This pane is not running omp.",
    };
  }

  const command = mode === "collab" ? "/collab" : mode === "collab-view" ? "/collab view" : "/collab stop";
  const sent = await sendCommand(target, command);
  if (!sent) return { ok: false, error: "Failed to deliver the command to this session." };

  if (mode === "collab-stop") {
    collabLinks.delete(paneId);
    return { ok: true };
  }

  // /collab (re-)prints the link synchronously once the command executes;
  // poll the target's own output for it rather than assuming a fixed delay.
  for (let attempt = 0; attempt < 15; attempt++) {
    await Bun.sleep(400);
    const link = extractCollabLink(await captureTarget(target, 40));
    if (link) {
      collabLinks.set(paneId, link);
      return { ok: true, link };
    }
  }
  return { ok: false, error: "No link appeared within 6s — check the session manually." };
}

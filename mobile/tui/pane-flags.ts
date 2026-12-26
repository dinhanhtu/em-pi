// Pin and Notify from an open pane, as the phone's pane settings have them (POST /api/panes/:id/pin and /watch). `p` and `W` used to
// work only on the Panes list, so a person who opened a rex `rx:` pane, saw its agent mid-run and wanted a note when it ends had to go
// back, find the row again and press `w` there. Whether a watch makes sense is the server's to say (a shell prompt is refused).

import type { Pane } from "../web/src/types.ts";
import { paneTitle } from "../web/src/logic.ts";
import type { Api } from "./api.ts";

export type PaneFlag = "pin" | "watch";

/** Flips the flag on the pane and returns what to tell the person. */
export async function flipFlag(api: Api, p: Pane, flag: PaneFlag): Promise<string> {
  const on = flag === "pin" ? p.pinnedAt === null : !p.watching;
  await api.post(`/api/panes/${encodeURIComponent(p.paneId)}/${flag}`, flag === "pin" ? { pinned: on } : { on });
  const name = paneTitle(p);
  if (flag === "pin") return on ? `Pinned ${name}.` : `Unpinned ${name}.`;
  return on ? `You will be told when ${name} finishes.` : `Stopped watching ${name}.`;
}

/** The marks after the pane's title in the open pane, so the next `p` or `W` is known before it is pressed. */
export const flagMarks = (p: Pane | undefined): string => [p && p.pinnedAt !== null ? "★ pinned" : "", p?.watching ? "watching" : ""].filter(Boolean).join(" · ");

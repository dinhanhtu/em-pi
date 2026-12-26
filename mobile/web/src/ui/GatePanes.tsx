import { gatePanes } from "../gatePanes.ts";
import { paneTitle } from "../logic.ts";
import { paneHash } from "../router.ts";
import type { Pane } from "../types.ts";
import { ActivityStrip } from "./ActivityStrip.tsx";

/** What the agents in the routine's project are doing now, under its question; a tap on the name opens the pane. */
export function GatePanes({ panes, folder }: { panes: readonly Pane[]; folder: string | null }) {
  const { shown, more } = gatePanes(panes, folder);
  if (shown.length === 0) return null;
  return (
    <div className="gate-panes">
      {shown.map((p) => (
        <div key={p.paneId}>
          <a className="gate-pane-name" href={paneHash(p.paneId)}>@{paneTitle(p)}</a>
          <ActivityStrip pane={{ ...p, subs: [] }} />
        </div>
      ))}
      {more > 0 && <div className="sub">+{more} more agent{more === 1 ? "" : "s"} in this project</div>}
    </div>
  );
}

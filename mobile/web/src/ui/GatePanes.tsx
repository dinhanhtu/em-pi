import { gatePanes, projectPanes } from "../gatePanes.ts";
import { paneTitle } from "../logic.ts";
import { paneHash } from "../router.ts";
import type { Pane } from "../types.ts";
import { ActivityStrip } from "./ActivityStrip.tsx";

/** What the agents in the routine's project are doing now, under its question; a tap on the name opens the pane. */
export const GatePanes = ({ panes, folder }: { panes: readonly Pane[]; folder: string | null }) => <PaneStrips {...gatePanes(panes, folder)} />;

/** The same under a project's row in the stats. */
export const ProjectPanes = ({ panes, name }: { panes: readonly Pane[]; name: string }) => <PaneStrips {...projectPanes(panes, name)} />;

function PaneStrips({ shown, more }: { shown: Pane[]; more: number }) {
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

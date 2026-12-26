import { busyPanes, gatePanes, projectPanes } from "../gatePanes.ts";
import { paneTitle } from "../logic.ts";
import { paneHash } from "../router.ts";
import type { Pane } from "../types.ts";
import { ActivityStrip } from "./ActivityStrip.tsx";

/** What the agents in the routine's project are doing now, under its question; a tap on the name opens the pane. */
export const GatePanes = ({ panes, folder }: { panes: readonly Pane[]; folder: string | null }) => <PaneStrips {...gatePanes(panes, folder)} />;

/** The same under a project's row in the stats. */
export const ProjectPanes = ({ panes, name }: { panes: readonly Pane[]; name: string }) => <PaneStrips {...projectPanes(panes, name)} />;

/** Under Notifications in Devices: who is working now, so a ping you get has a face. Nothing when no agent has anything to show. */
export function BusyPanes({ panes }: { panes: readonly Pane[] }) {
  const busy = busyPanes(panes);
  if (busy.shown.length === 0) return null;
  return (
    <>
      <h2 className="section">Agents working now</h2>
      <PaneStrips {...busy} where="" />
    </>
  );
}

function PaneStrips({ shown, more, where = " in this project" }: { shown: Pane[]; more: number; where?: string }) {
  if (shown.length === 0) return null;
  return (
    <div className="gate-panes">
      {shown.map((p) => (
        <div key={p.paneId}>
          <a className="gate-pane-name" href={paneHash(p.paneId)}>@{paneTitle(p)}</a>
          <ActivityStrip pane={{ ...p, subs: [] }} />
        </div>
      ))}
      {more > 0 && <div className="sub">+{more} more agent{more === 1 ? "" : "s"}{where}</div>}
    </div>
  );
}

import { statusHint } from "../statusHint.ts";
import type { Status } from "../types.ts";
import { StatusChip } from "./Chip.tsx";

/** Whether the agent in this pane is working, waiting for you or idle: the same word the pane list shows, kept in view above the transcript. */
export function PaneStatusBar({ status, since, runStart }: { status: Status; since: number | null; runStart?: number | null }) {
  const hint = statusHint(status, since, runStart);
  return (
    <div className="pane-status">
      <span role="status"><StatusChip status={status} /></span>
      {hint && <span className="pane-status-hint">{hint}</span>}
    </div>
  );
}

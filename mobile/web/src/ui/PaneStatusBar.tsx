import { runLength, timeAgo } from "../logic.ts";
import type { Status } from "../types.ts";
import { StatusChip } from "./Chip.tsx";

const HINT: Record<Status, (since: number | null) => string> = {
  working: () => "output is changing",
  attention: () => "answer below",
  idle: (since) => (since === null ? "" : since > Date.now() - 60000 ? "just went quiet" : `quiet for ${timeAgo(since)}`),
};

export const statusHint = (status: Status, since: number | null, runStart?: number | null): string => (status === "working" && runStart ? `running ${runLength(runStart)}` : HINT[status](since));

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

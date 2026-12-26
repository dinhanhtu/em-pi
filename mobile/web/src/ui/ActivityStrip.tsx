import { activityBars, activitySummary, worthShowing } from "../activityLogic.ts";
import type { Pane } from "../types.ts";
import "./activity.css";

/** What an agent pane did in the last half hour as coloured runs, and the tool it is in the middle of. */
export function ActivityStrip({ pane }: { pane: Pick<Pane, "activity" | "tool" | "busy"> }) {
  const segments = pane.activity ?? [];
  if (!worthShowing(segments, pane.busy && !!pane.tool)) return null;
  const now = Date.now();
  const summary = activitySummary(segments, now);
  return (
    <div className="activity">
      <div className="activity-track" role="img" aria-label={`Last 30 minutes: ${summary || "nothing yet"}`}>
        {activityBars(segments, now).map((b, i) => <i key={i} className={`act ${b.s}`} style={{ left: `${b.left}%`, width: `${b.width}%` }} />)}
      </div>
      {pane.tool ? (
        <div className="activity-tool"><span className="act-tool-name">{pane.tool.name}</span> {pane.tool.text.replace(/^[^:]*:\s*/, "")}</div>
      ) : summary ? (
        <div className="activity-cap">{summary}</div>
      ) : null}
    </div>
  );
}

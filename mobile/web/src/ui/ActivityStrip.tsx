import { activityBars, activitySummary, subRows, worthShowing } from "../activityLogic.ts";
import type { Pane } from "../types.ts";
import "./activity.css";

const SHOWN = 8;

/** A background job the agent is waiting on, with its progress bar when it reports a count. */
function Job({ job }: { job: NonNullable<Pane["jobs"]>[number] }) {
  const counted = job.done !== null && job.total ? job : null;
  return (
    <div className="act-job">
      <div className="act-job-line">
        <span className="act-tool-name">{job.kind}</span>
        <span className="act-job-label">{job.label}</span>
        <span className="act-job-meta">{[counted && `${counted.done}/${counted.total}`, job.elapsed].filter(Boolean).join(" · ")}</span>
      </div>
      {counted && <div className="act-job-bar"><i style={{ width: `${Math.min(100, (counted.done! / counted.total!) * 100)}%` }} /></div>}
    </div>
  );
}

/** Who the pane's agent spawned lately, each under the one that spawned it. */
function SubAgents({ subs, agent }: { subs: NonNullable<Pane["subs"]>; agent: string }) {
  const rows = subRows(subs);
  const going = rows.filter((r) => r.working).length;
  return (
    <div className="activity-subs">
      <div className="activity-cap">
        <span className="act-tool-name">{agent}</span> spawned {rows.length} sub-agent{rows.length === 1 ? "" : "s"}
        {going > 0 && ` · ${going} working`}
      </div>
      {rows.slice(0, SHOWN).map((r) => (
        <div key={r.id} className={`act-sub${r.working ? " working" : ""}`} style={{ paddingLeft: r.depth * 14 }}>
          <span className="act-sub-dot" aria-label={r.working ? "working" : "finished"} />
          {r.name}
        </div>
      ))}
      {rows.length > SHOWN && <div className="activity-cap">+{rows.length - SHOWN} more</div>}
    </div>
  );
}

/** What an agent pane did in the last half hour as coloured runs, the tool it is in the middle of, and the sub-agents it ran. */
export function ActivityStrip({ pane }: { pane: Pick<Pane, "activity" | "tool" | "busy" | "subs" | "jobs" | "agent" | "status"> }) {
  const segments = pane.activity ?? [];
  const track = worthShowing(segments, pane.busy && !!pane.tool);
  const subs = pane.subs ?? [];
  const jobs = pane.jobs ?? [];
  if (!track && subs.length === 0 && jobs.length === 0) return null;
  const now = Date.now();
  const summary = activitySummary(segments, now);
  return (
    <div className="activity">
      {track && (
        <>
          <div className="activity-track" role="img" aria-label={`Last 30 minutes: ${summary || "nothing yet"}`}>
            {activityBars(segments, now).map((b, i, all) => (
              // The newest run is the one still going while the pane is in that status.
              <i key={i} className={`act ${b.s}${i === all.length - 1 && b.s === pane.status && b.s !== "idle" ? " live" : ""}`} style={{ left: `${b.left}%`, width: `${b.width}%` }} />
            ))}
          </div>
          {pane.tool ? (
            <div className="activity-tool"><span className="act-tool-name">{pane.tool.name}</span> {pane.tool.text}</div>
          ) : summary ? (
            <div className="activity-cap">{summary}</div>
          ) : null}
        </>
      )}
      {jobs.map((j, i) => <Job key={i} job={j} />)}
      {subs.length > 0 && <SubAgents subs={subs} agent={pane.agent ?? "agent"} />}
    </div>
  );
}

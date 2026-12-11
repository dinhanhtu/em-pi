import { useState } from "react";
import { agoLabel, compact, countRows, RECENT_DAYS, recentSubAgents, usageLine } from "../logic.ts";
import type { SessionRow } from "../types.ts";

function Rows({ rows, depth }: { rows: SessionRow[]; depth: number }) {
  return (
    <>
      {rows.map((c) => (
        <div key={c.id}>
          <a href={`#/session/${c.id}`} style={{ paddingLeft: depth * 14 }}>
            <span className="chip agent">{c.agentName || "sub-agent"}</span>
            <span className="grow"><span className="t">{c.title}</span><span className="meta">{usageLine(c)}</span></span>
            <span className="sub">{agoLabel(c.updated)}{c.tokens ? ` · ${compact(c.tokens)}` : ""}</span>
          </a>
          {c.children && <Rows rows={c.children} depth={depth + 1} />}
        </div>
      ))}
    </>
  );
}

/** The sub-agents a session spawned, newest first, folded under its card with each one's own below it. Only the last few days show until asked. */
export function SubAgents({ rows, open = false }: { rows: SessionRow[]; open?: boolean }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return null;
  const shown = recentSubAgents(rows, all);
  const hidden = countRows(rows) - countRows(shown);
  const n = countRows(shown);
  const body = (
    <>
      <Rows rows={shown} depth={0} />
      {hidden > 0 && <button className="chip-btn" data-track="Show older sub-agents" style={{ width: "100%", minHeight: 44 }} onClick={() => setAll(true)}>Show {hidden} older</button>}
    </>
  );
  // Already under a heading that counts them (the transcript bar): no second one.
  if (open) return <div className="subagents">{body}</div>;
  return (
    <details className="subagents">
      <summary data-track="Sub-agents">{n ? `${n} sub-agent${n === 1 ? "" : "s"}` : `No sub-agents in ${RECENT_DAYS} days`}</summary>
      {body}
    </details>
  );
}

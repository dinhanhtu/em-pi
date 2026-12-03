import { agoLabel, compact } from "../logic.ts";
import type { SessionRow } from "../types.ts";

/** The sub-agent conversations a session spawned, folded under its card; each opens as a session of its own. */
export function SubAgents({ rows }: { rows: SessionRow[] }) {
  if (!rows.length) return null;
  return (
    <details className="subagents">
      <summary>{rows.length} sub-agent{rows.length === 1 ? "" : "s"}</summary>
      {rows.map((c) => (
        <a key={c.id} href={`#/session/${c.id}`}>
          <span className="chip agent">{c.agentName || "sub-agent"}</span>
          <span className="grow">{c.title}</span>
          <span className="sub">{agoLabel(c.updated)}{c.tokens ? ` · ${compact(c.tokens)}` : ""}</span>
        </a>
      ))}
    </details>
  );
}

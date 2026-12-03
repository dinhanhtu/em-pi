import { agoLabel, compact } from "../logic.ts";
import type { SessionRow } from "../types.ts";

const count = (rows: SessionRow[]): number => rows.reduce((n, r) => n + 1 + count(r.children ?? []), 0);

function Rows({ rows, depth }: { rows: SessionRow[]; depth: number }) {
  return (
    <>
      {rows.map((c) => (
        <div key={c.id}>
          <a href={`#/session/${c.id}`} style={{ paddingLeft: depth * 14 }}>
            <span className="chip agent">{c.agentName || "sub-agent"}</span>
            <span className="grow">{c.title}</span>
            <span className="sub">{agoLabel(c.updated)}{c.tokens ? ` · ${compact(c.tokens)}` : ""}</span>
          </a>
          {c.children && <Rows rows={c.children} depth={depth + 1} />}
        </div>
      ))}
    </>
  );
}

/** The sub-agent conversations a session spawned, folded under its card, each with its own below it; each opens as a session of its own. */
export function SubAgents({ rows }: { rows: SessionRow[] }) {
  if (!rows.length) return null;
  const n = count(rows);
  return (
    <details className="subagents">
      <summary>{n} sub-agent{n === 1 ? "" : "s"}</summary>
      <Rows rows={rows} depth={0} />
    </details>
  );
}

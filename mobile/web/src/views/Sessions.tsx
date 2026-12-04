import { useState } from "react";
import { usePoll } from "../hooks.ts";
import { agoLabel, compact, filterSessions, money, sizeLabel, summarizeSessions } from "../logic.ts";
import { ContentSearch } from "../ui/ContentSearch.tsx";
import { SubAgents } from "../ui/SubAgents.tsx";
import type { SessionAgent, SessionRow } from "../types.ts";

type Agent = "all" | SessionAgent;
const STEP = 100; // sessions loaded per agent, and how many more each "Load more" adds

export function Sessions() {
  const [limit, setLimit] = useState(STEP);
  const list = usePoll<{ sessions: SessionRow[] }>(`/api/sessions?limit=${limit}`);
  const [agent, setAgent] = useState<Agent>("all");
  const [query, setQuery] = useState("");
  const rows = (list.data?.sessions ?? []).map((r) => ({ ...r, agent: r.agent ?? "omp" }));
  const shown = filterSessions(rows, agent, query);
  const sum = summarizeSessions(shown);
  const capped = (["omp", "agy", "claude"] as const).some((a) => shown.some((r) => r.agent === a) && rows.filter((r) => r.agent === a).length >= limit);
  const count = (a: Agent) => (a === "all" ? rows.length : rows.filter((r) => r.agent === a).length);

  return (
    <>
      <ContentSearch />
      <div className="toolbar">
        <input type="search" value={query} placeholder="Search title, project, path" aria-label="Search sessions" onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="toolbar chips">
        {(["all", "omp", "agy", "claude"] as const).map((a) => (
          <button key={a} className="chip-btn" aria-pressed={agent === a} onClick={() => setAgent(a)}>{a === "all" ? "All" : a} · {count(a)}</button>
        ))}
      </div>
      {list.data && shown.length > 0 && (
        <div className="tiles three" aria-label="Totals for the sessions listed">
          <div className="tile"><div className="tile-label">Sessions</div><div className="tile-value">{sum.count}</div><div className="tile-sub">{capped ? `latest ${limit} per agent` : "all loaded"}</div></div>
          <div className="tile"><div className="tile-label">Cost</div><div className="tile-value">{sum.cost === 0 && sum.unpriced ? "n/a" : money(sum.cost)}</div><div className="tile-sub">{sum.unpriced ? "agy has no price" : "omp, Claude"}</div></div>
          <div className="tile"><div className="tile-label">Tokens</div><div className="tile-value">{compact(sum.tokens)}</div><div className="tile-sub">incl. cached</div></div>
        </div>
      )}
      {list.error && <div className="error">Could not load sessions: {list.error}</div>}
      {list.loading && !list.data && <div className="notice">Loading sessions…</div>}
      {list.data && shown.length === 0 && <div className="notice">No sessions match.</div>}
      {shown.map((s) => (
        <article className="card" key={s.id}>
          <a href={`#/session/${s.id}`} style={{ color: "inherit", textDecoration: "none", display: "block" }}>
            <div className="row">
              <div className="project grow">{s.project}</div>
              <span className="chip agent">{s.agent}</span>
            </div>
            <div className="prompt">{s.title}</div>
            <div className="sub">{agoLabel(s.updated)} · {sizeLabel(s.size)}{s.cost ? ` · ${money(s.cost)}` : ""}{s.tokens ? ` · ${compact(s.tokens)} tokens` : ""}</div>
          </a>
          <SubAgents rows={s.children ?? []} />
        </article>
      ))}
      {capped && list.data && <button className="chip-btn" style={{ width: "100%", minHeight: 44 }} onClick={() => setLimit(limit + STEP)}>Load more sessions</button>}
    </>
  );
}

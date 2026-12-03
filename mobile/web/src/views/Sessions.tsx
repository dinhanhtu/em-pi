import { useState } from "react";
import { usePoll } from "../hooks.ts";
import { agoLabel, compact, filterSessions, money, sizeLabel } from "../logic.ts";
import type { SessionAgent, SessionRow } from "../types.ts";

type Agent = "all" | SessionAgent;

export function Sessions() {
  const list = usePoll<{ sessions: SessionRow[] }>("/api/sessions?limit=100");
  const [agent, setAgent] = useState<Agent>("all");
  const [query, setQuery] = useState("");
  const rows = (list.data?.sessions ?? []).map((r) => ({ ...r, agent: r.agent ?? "omp" }));
  const shown = filterSessions(rows, agent, query);
  const count = (a: Agent) => (a === "all" ? rows.length : rows.filter((r) => r.agent === a).length);

  return (
    <>
      <div className="toolbar">
        <input type="search" value={query} placeholder="Search title, project, path" aria-label="Search sessions" onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="toolbar chips">
        {(["all", "omp", "agy", "claude"] as const).map((a) => (
          <button key={a} className="chip-btn" aria-pressed={agent === a} onClick={() => setAgent(a)}>{a === "all" ? "All" : a} · {count(a)}</button>
        ))}
      </div>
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
        </article>
      ))}
    </>
  );
}

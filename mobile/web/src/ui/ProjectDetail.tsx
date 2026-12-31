import { usePoll } from "../hooks.ts";
import { agoLabel, commitLine, gitLabel, STATUS_LABEL } from "../logic.ts";
import { go, paneHash } from "../router.ts";
import type { ProjectDetail as Detail } from "../types.ts";

/** A tapped project row, opened in place: where its git stands, the panes working in it and its latest sessions, each a tap to the page for it. */
export function ProjectDetail({ name, open, busy }: { name: string; open: () => void; busy: boolean }) {
  const detail = usePoll<Detail & { ok: true }>(`/api/projects/detail?name=${encodeURIComponent(name)}`);
  const d = detail.data;
  const branch = d ? gitLabel(d.git) : null;
  const commit = d ? commitLine(d.git) : null;
  return (
    <div className="project-detail">
      {detail.error && <div className="sub" role="alert">Could not read this project: {detail.error}</div>}
      {!d && !detail.error && <div className="sub">Reading{"\u2026"}</div>}
      {d && (
        <>
          <div className="project-section">
            <b>Git</b>
            {branch ? <div>{branch}{commit && <div className="sub">{commit}</div>}</div> : <div className="sub">Not a git repository.</div>}
          </div>
          <div className="project-section">
            <b>Panes</b>
            {d.panes.length === 0 ? <div className="sub">None open.</div> : d.panes.map((p) => (
              <button key={p.paneId} className="project-link" data-track="Open a project pane" onClick={() => go(paneHash(p.paneId))}>
                <span className="grow">{p.name}</span>
                <span className="sub">{[p.agent, STATUS_LABEL[p.status]].filter(Boolean).join(" \u00b7 ")}</span>
              </button>
            ))}
          </div>
          <div className="project-section">
            <b>Recent sessions</b>
            {d.sessions.length === 0 ? <div className="sub">None yet.</div> : d.sessions.map((s) => (
              <button key={s.id} className="project-link" data-track="Open a project session" onClick={() => go(`#/session/${s.id}`)}>
                <span className="grow">{s.title}</span>
                <span className="sub">{s.agent} {"\u00b7"} {agoLabel(s.updated)}</span>
              </button>
            ))}
          </div>
        </>
      )}
      <button className="chip-btn project-shell" data-track="Open a project" disabled={busy} onClick={open}>Open a shell here</button>
    </div>
  );
}

import { useMemo, useState } from "react";
import { useBarInsets } from "../useBarInsets.ts";
import { get, post } from "../api.ts";
import { usePoll, useRecent, useScrollPlace } from "../hooks.ts";
import { filterProjects, mayStillRun, openBlipNote, openFailNote, openHint, openRan, packDraft, rexPane } from "../logic.ts";
import { orderProjects, RECENT_PROJECTS_KEY } from "../projectOrder.ts";
import { go, paneHash, terminalHash } from "../router.ts";
import { backTabHash } from "../tabMemory.ts";
import type { OpenTarget, Project } from "../types.ts";
import { BackIcon } from "../ui/icons.tsx";
import { ProjectDetail } from "../ui/ProjectDetail.tsx";
import { GhostTextarea } from "../ui/GhostTextarea.tsx";
import { SearchField } from "../ui/SearchField.tsx";
import { useKept } from "../visitState.ts";

const AGENTS = ["omp", "claude", "agy"] as const;

/** Pick a folder under the projects directory (search by name) to open in a new tmux window: tap its name to see its git state, open panes and recent sessions in place, with a button for a shell pane there; *console* for the live terminal with its special keys, or an agent's name to open it and start that agent in one tap. */
export function Projects() {
  const app = useBarInsets();
  const place = useScrollPlace("projects");
  const list = usePoll<{ projects: Project[]; opens?: OpenTarget }>("/api/projects");
  const [recent, rememberProject] = useRecent(RECENT_PROJECTS_KEY);
  const [query, setQuery] = useKept("projects.query", "");
  const [openOnly, setOpenOnly] = useKept("projects.openOnly", false);
  const [opening, setOpening] = useState<string | null>(null);
  const [checking, setChecking] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ name: string; note: string } | null>(null);
  const [noting, setNoting] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [noteBusy, setNoteBusy] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const all = list.data?.projects ?? [];
  const openCount = all.filter((p) => p.open > 0).length;
  const shown = useMemo(() => orderProjects(filterProjects(openOnly ? all.filter((p) => p.open > 0) : all, query), recent), [all, openOnly, query, recent]);
  const filtering = query.trim() !== "";
  const filtered = openOnly || filtering;

  const open = async (p: Project, agent?: string, terminal = false) => {
    setMenu(null);
    setOpening(p.name);
    setFailed(null);
    const before = p.open;
    try {
      const r = await post<{ paneId: string }>("/api/projects/open", { name: p.name, ...(agent && { agent }) });
      rememberProject(p.name);
      // A rex block has no tmux session for the browser terminal to attach to; its pane page types into it through the composer and Keys.
      go(terminal && !rexPane(r.paneId) ? terminalHash(r.paneId) : paneHash(r.paneId)); // without an agent the new shell pane offers omp, agy and claude
    } catch (err) {
      setOpening(null);
      if (!mayStillRun(err)) {
        setFailed({ name: p.name, note: openFailNote((err as Error).message) });
        return;
      }
      // The reply never arrived but the window may still be opening: watch the live count before crying failed,
      // so an impatient retry cannot open a second window the first tap already made.
      setChecking(p.name);
      const opened = await openRan(p.name, before, () => get<{ projects: Project[] }>("/api/projects"), (ms) => new Promise<void>((r) => setTimeout(r, ms)));
      setChecking(null);
      setFailed({ name: p.name, note: openBlipNote(opened) });
    }
  };

  const sendNote = async (p: Project) => {
    setNoteBusy(true);
    setFailed(null);
    try {
      const r = await post<{ paneId: string; sent: boolean }>("/api/projects/note", { name: p.name, text: noteText });
      rememberProject(p.name);
      // A note that could not be typed yet (a fresh agent, an agent mid-question) waits in that pane's input box instead.
      if (!r.sent) {
        const packed = packDraft(noteText, Date.now());
        if (packed) localStorage.setItem(`draft:${r.paneId}:${p.name}`, packed);
      }
      setNoting(null);
      setNoteText("");
      go(paneHash(r.paneId));
    } catch (err) {
      setNoteBusy(false);
      setFailed({ name: p.name, note: (err as Error).message });
    }
  };

  return (
    <div className="app floating" ref={app}>
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to the tab you came from" onClick={() => go(backTabHash())}><BackIcon /></button>
        <h1>Open a project</h1>
      </header>
      <div className="find-bar">
        <SearchField
          type="search"
          value={query}
          placeholder="Search projects"
          aria-label="Search projects"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          onValue={setQuery} count={shown.length} storeKey="search-recent:projects" names={() => [...recent, ...all.map((p) => p.name)]}
          onKeyDown={(e) => (e.key === "Escape" ? setQuery("") : e.key === "Enter" && shown.length === 1 && void open(shown[0]!.project))}
        />
        <span className="find-count" aria-live="polite">{list.data ? `${shown.length}/${openOnly ? openCount : all.length}` : ""}</span>
      </div>
      {list.data?.opens && <div className={`open-hint ${list.data.opens}`} role="note"><span className="open-dot" />{openHint(list.data.opens)}</div>}
      <main className="content" ref={place}>
        {list.error && <div className="error" role="alert">{list.error}</div>}
        {(openCount > 0 || filtered) && (
          <div className="toolbar chips" role="group" aria-label="Filter projects">
            {/* Shut it is one chip naming the filter; a tap lists the choices, and picking one shuts it. */}
            {filtersOpen ? (
              <>
                {(openCount > 0 || openOnly) && (
                  <>
                    <button className="chip-btn" data-track="All projects filter" aria-pressed={!openOnly} onClick={() => { setOpenOnly(false); setFiltersOpen(false); }}>All · {all.length}</button>
                    <button className="chip-btn" data-track="Open now filter" aria-pressed={openOnly} onClick={() => { setOpenOnly(true); setFiltersOpen(false); }}>Open now · {openCount}</button>
                  </>
                )}
                {filtered && <button type="button" className="chip-btn" onClick={() => { setOpenOnly(false); setQuery(""); setFiltersOpen(false); }}>Clear filters</button>}
                <button type="button" className="chip-btn" aria-label="Hide the filters" onClick={() => setFiltersOpen(false)}>{"\u00d7"}</button>
              </>
            ) : (
              <button type="button" className="chip-btn" aria-pressed={filtered} aria-expanded={false} aria-label={`Filter projects: ${openOnly ? "Open now" : "All"}`} onClick={() => setFiltersOpen(true)}>{openOnly ? `Open now \u00b7 ${openCount}` : `All \u00b7 ${all.length}`} {"\u25be"}</button>
            )}
          </div>
        )}
        {!list.data && !list.error && <div className="notice">Loading projects…</div>}
        {list.data && shown.length === 0 && <div className="notice">{filtered ? "No project matches." : "No project folders found."}</div>}
        {shown.map(({ project: p, recent: isRecent }) => (
          <div className="card project-row" key={p.name} data-kind={p.git ? "git" : "folder"} data-open={p.open > 0 ? "" : undefined}>
            <button className="grow project-open" data-track="Show a project" aria-expanded={expanded === p.name} onClick={() => setExpanded(expanded === p.name ? null : p.name)}>
              <span className="project">{p.name}</span>
              <span className="sub">{[isRecent ? "recent" : null, p.git ? "git" : "folder", p.open > 0 ? `${p.open} pane${p.open === 1 ? "" : "s"} open` : null].filter(Boolean).join(" · ")}</span>
            </button>
            {opening === p.name ? <span className="open-label">Opening…</span> : checking === p.name ? <span className="open-label">Checking…</span> : (
              menu !== p.name ? (
                <span className="project-agents">
                  <button disabled={opening !== null || checking !== null} data-track="Start in a project" aria-expanded={false} aria-label={`Start something in ${p.name}`} onClick={() => setMenu(p.name)}>Start {"\u25be"}</button>
                </span>
              ) : (
              <span className="project-agents open">
                <button disabled={opening !== null || checking !== null} data-track="Open project in a terminal" aria-label={`Open ${p.name} in a terminal`} onClick={() => void open(p, undefined, true)}>console</button>
                {AGENTS.map((a) => <button key={a} disabled={opening !== null || checking !== null} data-track={`Open project and start ${a}`} aria-label={`Open ${p.name} and start ${a}`} onClick={() => void open(p, a)}>{a}</button>)}
                <button disabled={opening !== null || checking !== null} data-track="Send issues to a project" aria-label={`Send issues to ${p.name}`} onClick={() => { setMenu(null); setNoting(noting === p.name ? null : p.name); setNoteText(""); setFailed(null); }}>issues</button>
                <button aria-label="Hide the list" onClick={() => setMenu(null)}>{"\u00d7"}</button>
              </span>
              )
            )}
            {expanded === p.name && <ProjectDetail name={p.name} busy={opening !== null || checking !== null} open={() => void open(p)} />}
            {failed?.name === p.name && <span className="open-failed" role="alert">{failed.note}</span>}
            {noting === p.name && (
              <form className="snip-add proj-note" onSubmit={(e) => { e.preventDefault(); void sendNote(p); }}>
                <GhostTextarea rows={4} value={noteText} placeholder={`Issues you found in ${p.name}, one per line`} aria-label={`Issues to send to ${p.name}`} onValue={setNoteText} />
                <div className="snip-actions">
                  <button type="button" onClick={() => setNoting(null)}>Cancel</button>
                  <button type="submit" className="primary" disabled={noteBusy || !noteText.trim()}>{noteBusy ? "Sending…" : "Send"}</button>
                </div>
              </form>
            )}
          </div>
        ))}
      </main>
    </div>
  );
}

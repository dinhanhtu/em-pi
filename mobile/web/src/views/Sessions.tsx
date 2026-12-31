import { Fragment, useState } from "react";
import { usePoll, useStoredChoice, useStoredFlag, useStoredText } from "../hooks.ts";
import { go, paneHash } from "../router.ts";
import { dayHeadings } from "../sessionDays.ts";
import { SESSION_FILTER_KEYS, validRoutinePick } from "../sessionFilter.ts";
import { agoLabel, compact, filterSessions, money, sessionsLine, sizeLabel, summarizeSessions } from "../logic.ts";
import { ALIBABA } from "../modelLogic.ts";
import { ActivityStrip } from "../ui/ActivityStrip.tsx";
import { ContentSearch } from "../ui/ContentSearch.tsx";
import { SessionPreview } from "../ui/SessionPreview.tsx";
import { SubAgents } from "../ui/SubAgents.tsx";
import type { OpenSession, Pane, SessionAgent, SessionRow } from "../types.ts";
import { SearchField } from "../ui/SearchField.tsx";
import { useKept } from "../visitState.ts";

// "alibaba" is the omp sessions whose model comes from the Alibaba Token Plan, so it overlaps the omp chip.
type Agent = "all" | SessionAgent | "alibaba";
const AGENTS: readonly Agent[] = ["all", "omp", "agy", "claude", "alibaba"];
const isAgent = (r: SessionRow, a: Agent): boolean => (a === "alibaba" ? r.provider === ALIBABA : r.agent === a);
const STEP = 100; // sessions loaded per agent, and how many more each "Load more" adds

export function Sessions() {
  const [limit, setLimit] = useKept("sessions.limit", STEP);
  const list = usePoll<{ sessions: SessionRow[] }>(`/api/sessions?limit=${limit}`);
  const [agent, setAgent] = useStoredChoice(SESSION_FILTER_KEYS.agent, AGENTS, "all");
  const [query, setQuery] = useKept("sessions.query", "");
  const [onlyOpen, setOnlyOpen] = useStoredFlag(SESSION_FILTER_KEYS.onlyOpen, false);
  const [onlyRoutine, setOnlyRoutine] = useStoredFlag(SESSION_FILTER_KEYS.onlyRoutine, false);
  const [rawWhich, setRawWhich] = useStoredText(SESSION_FILTER_KEYS.routine, "");
  const [filtersOpen, setFiltersOpen] = useState(false);
  // One card is open at a time, so the list keeps its length and the preview reads only the session being looked at.
  const [peek, setPeek] = useState<string | null>(null);
  // The sessions that are open in a pane now (any agent), so they can be marked and the pane reached from here.
  const open = usePoll<{ sessions: OpenSession[] }>("/api/sessions/open", 5000);
  const openBy = new Map((open.data?.sessions ?? []).map((o) => [o.id, o]));
  // What an open session's agent is doing now; a closed one has no live strip, and its sub-agents are listed on the card already.
  const panes = usePoll<Pane[]>(openBy.size ? "/api/panes" : null, 5000);
  const paneBy = new Map((panes.data ?? []).map((p) => [p.paneId, p]));
  const rows = (list.data?.sessions ?? []).map((r) => ({ ...r, agent: r.agent ?? "omp" }));
  const openCount = rows.filter((r) => openBy.has(r.id)).length;
  const routineCount = rows.filter((r) => r.routine).length;
  const routineNames = [...new Set(rows.flatMap((r) => (r.routine ? [r.routine] : [])))];
  const effectiveOpen = onlyOpen && (!list.data || openCount > 0);
  const effectiveRoutine = onlyRoutine && (!list.data || routineCount > 0);
  const which = list.data ? validRoutinePick(rawWhich, routineNames) : (rawWhich || null);
  const scoped = rows
    .filter((r) => agent === "all" || isAgent(r, agent))
    .filter((r) => !effectiveOpen || openBy.has(r.id))
    .filter((r) => !effectiveRoutine || (which ? r.routine === which : r.routine));
  const shown = filterSessions(scoped, "all", query);
  const filtering = query.trim() !== "";
  const days = dayHeadings(shown);
  const sum = summarizeSessions(shown);
  const capped = (["omp", "agy", "claude"] as const).some((a) => shown.some((r) => r.agent === a) && rows.filter((r) => r.agent === a).length >= limit);
  const count = (a: Agent) => (a === "all" ? rows.length : rows.filter((r) => isAgent(r, a)).length);
  const hasFilters = agent !== "all" || effectiveOpen || effectiveRoutine || filtering;
  // The search box is its own control, so the chip names only the list filters.
  const listFilters = [agent !== "all" ? agent : null, effectiveOpen ? "Open now" : null, effectiveRoutine ? (which ?? "Routines") : null].filter(Boolean);
  const filterLabel = listFilters.length ? listFilters.join(" \u00b7 ") : `All \u00b7 ${rows.length}`;
  const clearFilters = () => {
    setQuery("");
    setAgent("all");
    setOnlyOpen(false);
    setOnlyRoutine(false);
    setRawWhich("");
  };

  return (
    <>
      <ContentSearch />
      <div className="toolbar">
        <SearchField
          type="search"
          value={query}
          placeholder="Search title, project, path"
          aria-label="Search sessions"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          onValue={setQuery} count={shown.length} storeKey="search-recent:sessions" names={() => rows.flatMap((r) => [r.project, r.title])}
          onKeyDown={(e) => e.key === "Escape" && setQuery("")}
        />
        {filtering && list.data && <span className="find-count" aria-live="polite">{shown.length}/{scoped.length}</span>}
      </div>
      <div className="toolbar chips">
        {/* Shut it is one chip naming the filters on; a tap lists them, and picking one shuts it (Routines stays open when it brings its names). */}
        {filtersOpen ? (
          <>
            {AGENTS.map((a) => (
              <button key={a} data-track="Agent filter" className="chip-btn" aria-pressed={agent === a} onClick={() => { setAgent(a); setFiltersOpen(false); }}>{a === "all" ? "All" : a} · {count(a)}</button>
            ))}
            {openCount > 0 && <button className="chip-btn" data-track="Open now filter" aria-pressed={effectiveOpen} onClick={() => { setOnlyOpen(!effectiveOpen); setFiltersOpen(false); }}>Open now · {openCount}</button>}
            {routineCount > 0 && <button className="chip-btn" data-track="Routines filter" aria-pressed={effectiveRoutine} onClick={() => { setOnlyRoutine(!effectiveRoutine); setRawWhich(""); if (effectiveRoutine || routineNames.length < 2) setFiltersOpen(false); }}>Routines · {routineCount}</button>}
            {hasFilters && <button type="button" className="chip-btn" onClick={() => { clearFilters(); setFiltersOpen(false); }}>Clear filters</button>}
            <button className="chip-btn" aria-label="Hide the filters" onClick={() => setFiltersOpen(false)}>{"\u00d7"}</button>
          </>
        ) : (
          <button className="chip-btn" data-track="Filters" aria-expanded={false} aria-pressed={listFilters.length > 0} aria-label={`Filter sessions: ${filterLabel}`} onClick={() => setFiltersOpen(true)}>{filterLabel} {"\u25be"}</button>
        )}
      </div>
      {filtersOpen && effectiveRoutine && routineNames.length > 1 && (
        <div className="toolbar chips" role="group" aria-label="Routine">
          {routineNames.map((n) => (
            <button key={n} data-track="Routine filter" className="chip-btn" aria-pressed={which === n} onClick={() => { setRawWhich(which === n ? "" : n); setFiltersOpen(false); }}>{n} · {rows.filter((r) => r.routine === n).length}</button>
          ))}
        </div>
      )}
      {list.data && shown.length > 0 && (
        <p className="sessions-sum">{sessionsLine(sum, capped ? limit : null)}</p>
      )}
      {list.error && <div className="error">Could not load sessions: {list.error}</div>}
      {list.loading && !list.data && <div className="notice">Loading sessions…</div>}
      {list.data && shown.length === 0 && (
        <div className="notice">
          {rows.length === 0
            ? "No sessions found."
            : `No ${agent === "all" ? "" : `${agent} `}${effectiveRoutine ? (which ? `${which} ` : "routine ") : ""}${effectiveOpen ? "open " : ""}sessions match.`}
          {hasFilters && rows.length > 0 && (
            <div className="toolbar chips" style={{ justifyContent: "center", marginTop: 8, marginBottom: 0 }}>
              {agent !== "all" && <button type="button" className="chip-btn" onClick={() => setAgent("all")}>All agents</button>}
              {effectiveOpen && <button type="button" className="chip-btn" onClick={() => setOnlyOpen(false)}>Show closed too</button>}
              {effectiveRoutine && <button type="button" className="chip-btn" onClick={() => (setOnlyRoutine(false), setRawWhich(""))}>All sessions</button>}
              {filtering && <button type="button" className="chip-btn" onClick={() => setQuery("")}>Clear search</button>}
            </div>
          )}
        </div>
      )}
      {shown.map((s) => (
        <Fragment key={s.id}>
          {days.has(s.id) && <h3 className="sessions-sum day-head">{days.get(s.id)}</h3>}
          <article className="card" data-agent={s.agent}>
            <div role="button" tabIndex={0} className="session-head" data-track="Preview session" aria-expanded={peek === s.id} onClick={() => setPeek(peek === s.id ? null : s.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setPeek(peek === s.id ? null : s.id); } }}>
              <div className="row">
                <div className="project grow">{s.project}</div>
                {openBy.has(s.id) && <span className="chip open"><span className="dot" />open now</span>}
                <span className="chip agent" data-agent={s.agent}>{s.agent}{s.provider === ALIBABA ? " \u00b7 alibaba" : ""}</span>
              </div>
              <div className="prompt">{s.title}</div>
              <div className="sub">{agoLabel(s.updated)} · {sizeLabel(s.size)}{s.cost ? ` · ${money(s.cost)}` : ""}{s.tokens ? ` · ${compact(s.tokens)} tokens` : ""}</div>
            </div>
            {peek === s.id && (
              <>
                <SessionPreview id={s.id} />
                <a className="chip-btn" data-track="Open session" href={`#/session/${s.id}`} style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 44, textDecoration: "none" }}>Open the transcript</a>
              </>
            )}
            {openBy.has(s.id) && <button className="chip-btn open-pane" onClick={() => go(paneHash(openBy.get(s.id)!.paneId))}>Open the pane · {openBy.get(s.id)!.label}</button>}
            {openBy.has(s.id) && paneBy.has(openBy.get(s.id)!.paneId) && <ActivityStrip pane={{ ...paneBy.get(openBy.get(s.id)!.paneId)!, subs: [] }} />}
            <SubAgents rows={s.children ?? []} />
          </article>
        </Fragment>
      ))}
      {capped && list.data && <button className="chip-btn" style={{ width: "100%", minHeight: 44 }} onClick={() => setLimit(limit + STEP)}>Load more sessions</button>}
    </>
  );
}

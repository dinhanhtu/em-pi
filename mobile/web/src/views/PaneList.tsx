import { useEffect, useMemo, useState, useSyncExternalStore, type MouseEvent } from "react";
import { post } from "../api.ts";
import { isUnreachable, subscribeOffline } from "../offline.ts";
import { canApprove, cardContext, filterPanes, gitLabel, isCollapsibleReply, lastSplit, paneGone, paneTitle, projectOf, runLength, searchHit, searchPanes, sortPanes, timeAgo, tokenSplit, totalsLabel } from "../logic.ts";
import { groupPanes, groupState, hasSuggestion, holdOrder, nextSuggested, suggestedLabel } from "../groupPanes.ts";
import { usePoll, useStoredFlag } from "../hooks.ts";
import { keep, keptValue, useKept } from "../visitState.ts";
import { ALIBABA } from "../modelLogic.ts";
import { autopilotText } from "../autopilotNote.ts";
import { paneHash } from "../router.ts";
import { REPLY_MODE_LABEL, splitReplyMode } from "../replyMode.ts";
import { rememberWalk } from "../walk.ts";
import { queueSend, usePendingSends } from "../pendingSend.ts";
import { markGhostSent } from "../ghostSent.ts";
import { usePressedChipInView } from "../usePressedChip.ts";
import { stepProject } from "../swipeProject.ts";
import { useProjectSwipe } from "../useProjectSwipe.ts";
import { SWIPE_HINT_KEY, SwipeHint } from "../ui/SwipeHint.tsx";
import { track } from "../usage.ts";
import type { Pane, SystemInfo } from "../types.ts";
import { AgentChip, StatusChip } from "../ui/Chip.tsx";
import { useBulkModel } from "../ui/BulkModel.tsx";
import { useAsk } from "../ui/AskBox.tsx";
import { AutopilotCountdown } from "../ui/AutopilotCountdown.tsx";
import { ApprovalPanel } from "../ui/ApprovalPanel.tsx";
import { ChevronIcon, PinIcon, SearchIcon } from "../ui/icons.tsx";
import { StewardDesk } from "../ui/StewardDesk.tsx";
import { PaneName } from "../ui/PaneName.tsx";
import { QuickSend } from "../ui/QuickSend.tsx";
import { ReplyFoot } from "../ui/ReplyFoot.tsx";
import { cachedPrefs, fetchPrefs, setProjectPrefs, viOn, type TranslatePrefs } from "../translateLogic.ts";
import { SystemStrip } from "../ui/SystemStrip.tsx";
import { CodeRunTarget } from "../ui/CodeRun.tsx";
import { RichText } from "../ui/RichText.tsx";
import { SearchField } from "../ui/SearchField.tsx";

function PaneCard({ pane, collapseAll, query, onChange, prefs, onPrefs }: { pane: Pane; collapseAll: boolean; query: string; onChange: () => void; prefs: TranslatePrefs | null; onPrefs: (p: TranslatePrefs) => void }) {
  const hit = searchHit(pane, query);
  const sending = usePendingSends().some((i) => i.paneId === pane.paneId && i.state === "waiting");
  const last = pane.preview.split("\n").filter(Boolean).pop() ?? "";
  const sent = pane.lastPrompt ? splitReplyMode(pane.lastPrompt) : null;
  const ctx = cardContext(pane.context);
  const [error, setError] = useState<string | null>(null);
  const [override, setOverride] = useState<boolean | null>(null);
  const [statsOpen, setStatsOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  useEffect(() => setOverride(null), [collapseAll]);
  const collapsed = override ?? collapseAll;
  const replyText = pane.lastReplyMd ?? pane.lastReply;
  const project = projectOf(pane.cwd);
  const wantVi = viOn(prefs, project);
  const [vi, setVi] = useState<{ src: string; vi: string } | null>(null);
  useEffect(() => {
    if (!wantVi || !replyText) return void setVi(null);
    let live = true;
    void post<{ vi?: string }>("/api/translate", { text: replyText, project })
      .then((r) => live && r.vi && setVi({ src: replyText, vi: r.vi }))
      .catch(() => {}); // a dead helper leaves the card in English, which is the point
    return () => {
      live = false;
    };
  }, [wantVi, replyText, project]);
  const shownReply = (vi && vi.src === replyText ? vi.vi : replyText) ?? "";
  const canCollapse = isCollapsibleReply(replyText);
  const clamp = collapsed && canCollapse;
  const pinned = pane.pinnedAt !== null;
  // Sharing is started from the terminal; the card only offers to open or stop one that is running.
  const shared = pane.isOmp && !!pane.collabLink;
  const onAlibaba = pane.context?.provider === ALIBABA;
  const { ask, node: askNode } = useAsk();
  const close = async () => {
    if (!(await ask(`Close ${pane.agent}? It is stopped.`, "close the agent"))) return;
    setError(null);
    try {
      await post(`/api/panes/${encodeURIComponent(pane.paneId)}/close`, {});
      onChange();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const remove = async () => {
    if (!(await ask(`Remove ${pane.name || pane.target}? Whatever runs in it is stopped.`, "remove the pane"))) return;
    setError(null);
    try {
      await post(`/api/panes/${encodeURIComponent(pane.paneId)}/remove`, {});
      onChange();
    } catch (err) {
      // A pane that is already gone is what Remove was after: refresh the list instead of leaving an error on a dead card.
      if (paneGone((err as Error).message)) onChange();
      else setError((err as Error).message);
    }
  };
  const stopSharing = async () => {
    setError(null);
    try {
      await post(`/api/panes/${encodeURIComponent(pane.paneId)}/collab-stop`);
      onChange();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const sendGhost = () => {
    setError(null);
    const text = pane.ghost ?? "";
    queueSend(pane.paneId, paneTitle(pane), text, async () => {
      await post(`/api/panes/${encodeURIComponent(pane.paneId)}/send`, { text });
      markGhostSent(pane.paneId, text);
      onChange();
    });
  };
  const togglePin = async () => {
    setError(null);
    try {
      await post(`/api/panes/${encodeURIComponent(pane.paneId)}/pin`, { pinned: !pinned });
      onChange();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const onReplyClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!canCollapse) return;
    if (window.getSelection()?.toString()) return;
    if ((e.target as HTMLElement).closest("a, button, summary")) return;
    setOverride(!collapsed);
  };
  return (
    <article className={`card ${pane.status === "attention" ? "attention" : ""} ${pinned ? "pinned" : ""}`}>
      <a className="card-link" data-track="Open pane" href={paneHash(pane.paneId)} style={{ color: "inherit", textDecoration: "none", display: "block" }}>
        <div className="row">
          <div className="grow">
            <div className="project">{paneTitle(pane)}</div>
            {!pane.name && pane.sessionTitle && <div className="sub session-title">{pane.sessionTitle}</div>}
            {pane.autopilotIn != null && <AutopilotCountdown ms={pane.autopilotIn} />}
            {pane.autopilot && <div className={`sub autopilot-note ${pane.autopilot.action}`}>{autopilotText(pane.autopilot)} · {timeAgo(pane.autopilot.at)}</div>}
            <div className="sub">{pane.name ? `${projectOf(pane.cwd)} · ` : ""}{pane.target} · {pane.runStart ? `running ${runLength(pane.runStart)}` : timeAgo(pane.lastChange)}</div>
            {gitLabel(pane.git) && <div className="sub">{gitLabel(pane.git)}</div>}
            {(pane.totals || pane.context?.last || ctx || onAlibaba) && (
              // Shut it is one line (cost and context, the two worth a glance); a tap lists the rest. The card is a link, so the tap must not follow it.
              <button type="button" className={`stats-toggle${ctx ? ` ${ctx.tone}` : ""}`} aria-expanded={statsOpen} aria-label={statsOpen ? "Hide usage details" : "Show usage details"} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setStatsOpen(!statsOpen); }}>
                {[pane.totals && totalsLabel(pane.totals).split(" \u00b7 ")[0], ctx?.text, onAlibaba && "alibaba"].filter(Boolean).join(" \u00b7 ")} {statsOpen ? "\u25b4" : "\u25be"}
              </button>
            )}
            {statsOpen && (
              <>
                {pane.totals && <div className="sub">{totalsLabel(pane.totals)}</div>}
                {pane.totals && tokenSplit(pane.totals) && <div className="sub">{tokenSplit(pane.totals)}</div>}
                {pane.context?.last && <div className="sub">{lastSplit(pane.context.last)}</div>}
              </>
            )}
          </div>
          {pane.agent && <AgentChip agent={pane.agent} nested={pane.nested} />}
          {pane.agent && <StatusChip status={pane.status} />}
        </div>
        {sent ? <div className="prompt"><span>{sent.mode && <span className="chip mode">{REPLY_MODE_LABEL[sent.mode]}</span>}{sent.body}</span></div> : <div className="prompt dim">{last || "(no output)"}</div>}
      </a>
      {hit && (
        <div className="search-found">
          <span className="dim">{hit.where === "reply" ? "In the reply" : "On the screen"}:</span> {hit.before}<mark>{hit.hit}</mark>{hit.after}
        </div>
      )}
      {replyText && (
        <div
          className={`card-reply${canCollapse ? " collapsible" : ""}${clamp ? " collapsed" : ""}`}
          title={canCollapse ? (collapsed ? "Tap to expand reply" : "Tap to collapse reply") : undefined}
          onClick={onReplyClick}
        >
          <CodeRunTarget.Provider value={{ paneId: pane.paneId }}><RichText text={shownReply} /></CodeRunTarget.Provider>
        </div>
      )}
      {replyText && (
        <ReplyFoot
          paneId={pane.paneId}
          text={replyText}
          project={project}
          vi={wantVi}
          onLang={(next) => void setProjectPrefs(project, next).then(onPrefs).catch(() => {})}
        />
      )}
      {pane.ghost && !pane.busy && (
        <div className="actions">
          <button className="primary ghost-send" disabled={sending} onClick={sendGhost} title={`Send what ${pane.agent} suggests: ${pane.ghost}`} aria-label={`Send the suggested message: ${pane.ghost}`}>{"\u21b5"} {sending ? "Sending\u2026" : pane.ghost}</button>
          {/* The pane page fills its box with the suggestion; this is the way there for someone who wants to change it first. */}
          <button data-track="Edit the suggested message" disabled={sending} onClick={() => { location.hash = paneHash(pane.paneId); }} aria-label="Edit the suggested message before sending it">Edit</button>
        </div>
      )}
      {pane.status === "attention" && canApprove(pane.agent) && <ApprovalPanel paneId={pane.paneId} />}
      {pane.agent && <QuickSend paneId={pane.paneId} name={paneTitle(pane)} onSent={onChange} />}
      <div className="actions">
        {/* Shut it is one chip naming what is inside; a tap lists them, and using one shuts it again. */}
        {actionsOpen ? (
          <>
            <button aria-pressed={pinned} onClick={() => { setActionsOpen(false); void togglePin(); }}><PinIcon />{pinned ? "Unpin" : "Pin to top"}</button>
            <PaneName
              name={pane.name ?? ""}
              onClose={() => setActionsOpen(false)}
              onSave={async (next) => {
                setError(null);
                try {
                  const out = await post(`/api/panes/${encodeURIComponent(pane.paneId)}/name`, { name: next });
                  onChange();
                  return out ?? true; // the box closes on anything but undefined
                } catch (err) {
                  setError((err as Error).message);
                }
              }}
            />
            {canCollapse && (
              <button data-track="Toggle reply" aria-expanded={!collapsed} onClick={() => { setActionsOpen(false); setOverride(!collapsed); }}>
                <ChevronIcon up={!collapsed} />{collapsed ? "Expand" : "Collapse"}
              </button>
            )}
            {shared && <a className="chip" href={pane.collabLink!} target="_blank" rel="noopener" style={{ minHeight: 44, padding: "0 14px" }} onClick={() => setActionsOpen(false)}>Open shared session</a>}
            {shared && <button className="danger" onClick={() => { setActionsOpen(false); void stopSharing(); }}>Stop sharing</button>}
            {pane.agent ? <button className="danger" onClick={() => { setActionsOpen(false); void close(); }}>Close</button> : <button className="danger" onClick={() => { setActionsOpen(false); void remove(); }}>Remove</button>}
            <button aria-label="Hide card actions" onClick={() => setActionsOpen(false)}>{"\u00d7"}</button>
          </>
        ) : (
          <button aria-expanded={false} aria-pressed={pinned} aria-label="Card actions" onClick={() => setActionsOpen(true)}>
            {[pinned ? "Pinned" : "Pin", pane.name ? "Rename" : "Name", ...(shared ? ["Sharing"] : []), ...(canCollapse ? [collapsed ? "Expand" : "Collapse"] : []), pane.agent ? "Close" : "Remove"].join(" \u00b7 ")} {"\u25be"}
          </button>
        )}
      </div>
      {askNode}
      {error && <div className="error" role="alert">{error}</div>}
    </article>
  );
}

/** The search box appears once a list is long enough to need it. */
const SEARCH_FROM = 4;

interface Props {
  panes: Pane[] | null;
  error: string | null;
  reload: () => void;
}

export function PaneList({ panes, error, reload }: Props) {
  // The note at the top already says the dashboard is down; the same failure in red below it is a second voice.
  const down = useSyncExternalStore(subscribeOffline, isUnreachable);
  const system = usePoll<SystemInfo>("/api/system", 60_000).data;
  // Without tmux the panes live in this dashboard: they work, but a restart takes them and no desktop can attach.
  const inProcess = system?.panes?.backend === "pty";
  const [showAll, setShowAll] = useStoredFlag("em-pi.panes.showAll", false);
  const [query, setQuery] = useKept("panes.query", "");
  const [needsOnly, setNeedsOnly] = useKept("panes.needsOnly", false);
  const [alibabaOnly, setAlibabaOnly] = useKept("panes.alibabaOnly", false);
  const [suggestedOnly, setSuggestedOnly] = useKept("panes.suggestedOnly", false);
  const [projectFilter, setProjectFilter] = useKept<string | null>("panes.project", null);
  const [byProject, setByProject] = useStoredFlag("em-pi.panes.byProject", false);
  const [collapseReplies, setCollapseReplies] = useStoredFlag("em-pi.panes.collapseReplies", true);
  // which projects read in Vietnamese: one fetch for the visit, updated by the cards' VI button
  const [prefs, setPrefs] = useState<TranslatePrefs | null>(() => cachedPrefs());
  useEffect(() => {
    void fetchPrefs().then(setPrefs).catch(() => {});
  }, []);
  const listed = useMemo(() => (panes ? filterPanes(panes, showAll) : []), [panes, showAll]);
  const projects = useMemo(() => groupPanes(sortPanes(listed)), [listed]);
  // The chip row keeps the order it first had this visit, also across opening a pane and coming back.
  const chips = useMemo(() => holdOrder(keptValue<string[]>("panes.chipOrder", []), projects), [projects]);
  useEffect(() => keep("panes.chipOrder", chips.map((g) => g.key)), [chips]);
  const effectiveProject = projectFilter && projects.some((g) => g.key === projectFilter) ? projectFilter : null;
  const waiting = listed.filter((p) => p.status === "attention").length;
  const suggestions = listed.filter(hasSuggestion).length;
  const onAlibaba = listed.filter((p) => p.context?.provider === ALIBABA).length;
  const narrowed = listed.filter(
    (p) =>
      (!needsOnly || p.status === "attention") &&
      (!alibabaOnly || p.context?.provider === ALIBABA) &&
      (!suggestedOnly || hasSuggestion(p)) &&
      (!effectiveProject || p.cwd === effectiveProject),
  );
  const visible = sortPanes(searchPanes(narrowed, query));
  // A pane's Previous/Next arrows walk this very list, its filters and search included (the ids are the same on every render
  // unless the list itself changed, so the join is the cheap key to react to).
  const shown = visible.map((p) => p.paneId);
  const shownKey = shown.join("\n");
  useEffect(() => {
    rememberWalk(shownKey ? shown : []);
  }, [shownKey]);
  const filtering = query.trim() !== "";
  const filtered = needsOnly || alibabaOnly || suggestedOnly || effectiveProject !== null || filtering;
  const hiddenShellHits = panes && !showAll && !needsOnly && !alibabaOnly && !suggestedOnly && !effectiveProject && filtering && visible.length === 0 ? searchPanes(panes, query).length : 0;
  // omp and Claude Code panes take /model; the list offers one pick for all of them that are shown.
  const modelTargets = visible.filter((p) => p.agent === "omp" || p.agent === "claude");
  const bulkModel = useBulkModel(modelTargets, reload);
  const nextGhost = nextSuggested(chips, effectiveProject);
  const projectRow = usePressedChipInView(effectiveProject, projects.length >= 2);
  // The project chips were 514 taps in a day, the way the phone moves between projects; a swipe steps along the same row.
  const [swipeHintSeen, setSwipeHintSeen] = useStoredFlag(SWIPE_HINT_KEY, false);
  useProjectSwipe(projects.length >= 2, (step) => {
    const to = stepProject(chips.map((g) => g.key), effectiveProject, step);
    if (to === undefined) return;
    track("tap", "Swipe to project");
    setSwipeHintSeen(true); // a swipe proves it was found
    setProjectFilter(to);
  });
  const [scopeOpen, setScopeOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const canFind = listed.length >= SEARCH_FROM || query !== "";
  const clearFilters = () => {
    setNeedsOnly(false);
    setAlibabaOnly(false);
    setSuggestedOnly(false);
    setProjectFilter(null);
    setQuery("");
  };

  return (
    <>
      <SystemStrip />
      {panes && panes.some((p) => p.agent) && <StewardDesk panes={panes} />}
      {inProcess && (
        <section className="notice" aria-label="Panes run in this dashboard">
          <strong>Panes run inside this dashboard: tmux is not installed.</strong> They stop when it restarts, and no desktop terminal can attach. Install tmux to keep panes across restarts.
        </section>
      )}
      <div className="chips scroll-row">
        {/* Agents or All panes: shut it shows the one in force, a tap shows both, and picking one shuts it again. */}
        {scopeOpen ? (
          <>
            <button className="chip-btn" aria-pressed={!showAll} onClick={() => { setShowAll(false); setScopeOpen(false); }}>Agents</button>
            <button className="chip-btn" aria-pressed={showAll} onClick={() => { setShowAll(true); setScopeOpen(false); }}>All panes</button>
          </>
        ) : (
          <button className="chip-btn" aria-pressed aria-expanded={false} aria-label={`Showing ${showAll ? "all panes" : "agents"}. Tap to change`} onClick={() => setScopeOpen(true)}>{showAll ? "All panes" : "Agents"} ▾</button>
        )}
        {(waiting > 0 || needsOnly) && <button className="chip-btn" data-track="Needs you" aria-pressed={needsOnly} onClick={() => setNeedsOnly(!needsOnly)}>Needs you · {waiting}</button>}
        {(suggestions > 0 || suggestedOnly) && <button className="chip-btn" data-track="Suggested panes" aria-pressed={suggestedOnly} onClick={() => setSuggestedOnly(!suggestedOnly)} title="Idle panes with a suggested message ready to send">Suggested {"\u21b5"} {suggestions}</button>}
        {(onAlibaba > 0 || alibabaOnly) && <button className="chip-btn" data-track="Alibaba panes" aria-pressed={alibabaOnly} onClick={() => setAlibabaOnly(!alibabaOnly)} title="Panes whose model comes from the Alibaba Token Plan">Alibaba · {onAlibaba}</button>}
        {(projects.length >= 2 || byProject) && effectiveProject === null && (
          <button className="chip-btn" aria-pressed={byProject} onClick={() => setByProject(!byProject)} title="Gather the panes of one folder under its name">By project</button>
        )}
        {canFind && <button className="chip-btn" data-track="Find a pane" aria-pressed={findOpen || filtering} aria-expanded={findOpen || filtering} aria-label="Find a pane" onClick={() => { if (findOpen || filtering) { setQuery(""); setFindOpen(false); } else setFindOpen(true); }}><SearchIcon /></button>}
        <button className="chip-btn" data-track="Collapse replies" aria-pressed={collapseReplies} onClick={() => setCollapseReplies(!collapseReplies)} title="Collapse long replies on pane cards">Collapse</button>
        {filtered && <button type="button" className="chip-btn" onClick={clearFilters}>Clear filters</button>}
        {modelTargets.length > 0 && bulkModel.chip}
        <a className="chip-btn open-project" href="#/projects">+ Project</a>
      </div>
      {bulkModel.panel}
      {(projects.length >= 2 || effectiveProject !== null) && (
        <div ref={projectRow} className="toolbar chips project-chips" role="group" aria-label="Filter by project">
          <button className="chip-btn" data-track="All projects chip" aria-pressed={effectiveProject === null} onClick={() => setProjectFilter(null)}>All projects · {listed.length}</button>
          {nextGhost && <button className="chip-btn next-ghost" data-track="Next project with a suggestion" onClick={() => setProjectFilter(nextGhost.key)} title={`Show ${nextGhost.title}, where ${suggestedLabel(nextGhost)}`}>Next {"\u21b5"}</button>}
          {chips.map((g) => (
            <button key={g.key} className="chip-btn" data-track="Project chip" aria-pressed={effectiveProject === g.key} onClick={() => setProjectFilter(effectiveProject === g.key ? null : g.key)}>
              <span className={`dot ${groupState(g)}`} aria-hidden="true" />
              <span>{g.title} · {g.panes.length}</span>
              {/* The walk from project to project (about half the chip taps, a day's log) was looking for the ones with a suggestion to send. */}
              {g.suggested > 0 && <span className="chip-ghost" role="img" aria-label={suggestedLabel(g)} title={suggestedLabel(g)}>{"\u21b5"}</span>}
            </button>
          ))}
        </div>
      )}
      <SwipeHint show={projects.length >= 2 && !swipeHintSeen} text="Swipe left or right to change project." label="Got it, swipe hint" onSeen={() => setSwipeHintSeen(true)} />
      {canFind && (findOpen || filtering) && (
        <div className="toolbar">
          <SearchField type="search" autoFocus={!filtering} value={query} placeholder="Find a pane: name, project, words from it" aria-label="Find a pane" onValue={setQuery} count={visible.length} storeKey="search-recent:panes" names={() => [...listed.map((p) => paneTitle(p)), ...projects.map((g) => g.title)]} onKeyDown={(e) => e.key === "Escape" && setQuery("")} />
          {filtering && <span className="sub" role="status">{visible.length} of {listed.length}</span>}
        </div>
      )}
      {error && !down && <div className="error">Could not refresh: {error}</div>}
      {!panes && !error && <div className="notice">Loading panes…</div>}
      {panes && visible.length === 0 && (
        <div className="notice">
          {filtering ? `No pane matches "${query.trim()}".` : needsOnly ? "Nothing needs you right now." : suggestedOnly ? "No pane has a suggested message ready." : alibabaOnly ? "No pane is on the Alibaba Token Plan." : effectiveProject ? "No pane in that project matches." : showAll ? "No tmux panes found." : "No agent panes running."}
          {hiddenShellHits > 0 && (
            <div style={{ marginTop: 8 }}>
              <button type="button" className="chip-btn" data-track="Show shell panes" onClick={() => setShowAll(true)}>Show {hiddenShellHits} shell {hiddenShellHits === 1 ? "pane" : "panes"}</button>
            </div>
          )}
        </div>
      )}
      {byProject && effectiveProject === null
        ? groupPanes(visible).map((g) => (
            <section key={g.key} className="pane-group" aria-label={g.title}>
              <h2 className="group-title">{g.title}<span className="sub">{g.panes.length}{g.waiting > 0 ? ` · ${g.waiting} need you` : ""}</span></h2>
              {g.panes.map((p) => <PaneCard key={p.paneId} pane={p} collapseAll={collapseReplies} query={query} onChange={reload} prefs={prefs} onPrefs={setPrefs} />)}
            </section>
          ))
        : visible.map((p) => <PaneCard key={p.paneId} pane={p} collapseAll={collapseReplies} query={query} onChange={reload} prefs={prefs} onPrefs={setPrefs} />)}
    </>
  );
}

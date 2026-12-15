import { useEffect, useState } from "react";
import { post } from "../api.ts";
import { activeMute, canApprove, cardContext, filterPanes, gitLabel, lastSplit, paneTitle, projectOf, runLength, searchPanes, sortPanes, timeAgo, tokenSplit, totalsLabel, unmuteLabel } from "../logic.ts";
import { groupPanes } from "../groupPanes.ts";
import { usePoll, useStoredFlag } from "../hooks.ts";
import { ALIBABA } from "../modelLogic.ts";
import { paneHash } from "../router.ts";
import { rememberWalk } from "../walk.ts";
import type { Pane, SystemInfo } from "../types.ts";
import { AgentChip, StatusChip } from "../ui/Chip.tsx";
import { BulkModel } from "../ui/BulkModel.tsx";
import { ApprovalPanel } from "../ui/ApprovalPanel.tsx";
import { PinIcon } from "../ui/icons.tsx";
import { StewardDesk } from "../ui/StewardDesk.tsx";
import { QuotaStrip } from "../ui/QuotaStrip.tsx";
import { SystemStrip } from "../ui/SystemStrip.tsx";

function Collab({ pane, onDone }: { pane: Pane; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (mode: "collab-stop") => {
    setBusy(true);
    setError(null);
    try {
      await post(`/api/panes/${encodeURIComponent(pane.paneId)}/${mode}`);
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  // Sharing is started from the terminal; the card only offers to open or stop one that is running.
  if (!pane.collabLink) return null;
  return (
    <>
      <div className="actions">
        <a className="chip" href={pane.collabLink} target="_blank" rel="noopener" style={{ minHeight: 44, padding: "0 14px" }}>Open shared session</a>
        <button className="danger" disabled={busy} onClick={() => run("collab-stop")}>Stop sharing</button>
      </div>
      {error && <div className="error">{error}</div>}
    </>
  );
}

function PaneCard({ pane, onChange }: { pane: Pane; onChange: () => void }) {
  const last = pane.preview.split("\n").filter(Boolean).pop() ?? "";
  const ctx = cardContext(pane.context);
  const [error, setError] = useState<string | null>(null);
  const pinned = pane.pinnedAt !== null;
  const mutedUntil = activeMute(pane.mutedUntil);
  const mute = async (minutes: number) => {
    setError(null);
    try {
      await post(`/api/panes/${encodeURIComponent(pane.paneId)}/mute`, { minutes });
      onChange();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const watch = async () => {
    setError(null);
    try {
      await post(`/api/panes/${encodeURIComponent(pane.paneId)}/watch`, { on: !pane.watching });
      onChange();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const sendGhost = async () => {
    setError(null);
    try {
      await post(`/api/panes/${encodeURIComponent(pane.paneId)}/send`, { text: pane.ghost });
      onChange();
    } catch (err) {
      setError((err as Error).message);
    }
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
  return (
    <article className={`card ${pane.status === "attention" ? "attention" : ""} ${pinned ? "pinned" : ""}`}>
      <a className="card-link" data-track="Open pane" href={paneHash(pane.paneId)} style={{ color: "inherit", textDecoration: "none", display: "block" }}>
        <div className="row">
          <div className="grow">
            <div className="project">{paneTitle(pane)}</div>
            <div className="sub">{pane.name ? `${projectOf(pane.cwd)} · ` : ""}{pane.target} · {pane.runStart ? `running ${runLength(pane.runStart)}` : timeAgo(pane.lastChange)}</div>
            {gitLabel(pane.git) && <div className="sub">{gitLabel(pane.git)}</div>}
            {pane.totals && <div className="sub">{totalsLabel(pane.totals)}</div>}
            {pane.totals && tokenSplit(pane.totals) && <div className="sub">{tokenSplit(pane.totals)}</div>}
            {pane.context?.last && <div className="sub">{lastSplit(pane.context.last)}</div>}
            {ctx && <div className="sub"><span className={`ctx ${ctx.tone}`}>{ctx.text}</span></div>}
          </div>
          {pane.context?.provider === ALIBABA && <span className="chip agent">alibaba</span>}
          {pane.agent && <AgentChip agent={pane.agent} nested={pane.nested} />}
          {pane.agent && <StatusChip status={pane.status} />}
        </div>
        {pane.lastPrompt ? <div className="prompt">{pane.lastPrompt}</div> : <div className="prompt dim">{last || "(no output)"}</div>}
        {pane.lastReply && <div className="reply">{pane.lastReply}</div>}
      </a>
      {pane.ghost && !pane.busy && (
        <div className="actions">
          <button className="primary ghost-send" onClick={() => void sendGhost()} title={`Send what ${pane.agent} suggests: ${pane.ghost}`} aria-label={`Send the suggested message: ${pane.ghost}`}>{"\u21b5"} {pane.ghost}</button>
        </div>
      )}
      {pane.status === "attention" && canApprove(pane.agent) && <ApprovalPanel paneId={pane.paneId} />}
      <div className="actions">
        <button aria-pressed={pinned} onClick={() => void togglePin()}><PinIcon />{pinned ? "Unpin" : "Pin to top"}</button>
        {pane.agent && <button aria-pressed={pane.watching} onClick={() => void watch()} title="One notification when its current run ends, even if finished alerts are off or the pane is muted">{pane.watching ? "Watching" : "Notify when done"}</button>}
        {pane.agent && (mutedUntil !== null ? (
          <button aria-pressed onClick={() => void mute(0)}>{unmuteLabel(mutedUntil)}</button>
        ) : (
          <>
            <button onClick={() => void mute(60)} title="Hold back its finished and idle notifications">Mute 1h</button>
            <button onClick={() => void mute(480)} title="Hold back its finished and idle notifications">Mute 8h</button>
          </>
        ))}
      </div>
      {error && <div className="error" role="alert">{error}</div>}
      {pane.isOmp && <Collab pane={pane} onDone={onChange} />}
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
  const system = usePoll<SystemInfo>("/api/system", 60_000).data;
  // Without tmux the panes live in this dashboard: they work, but a restart takes them and no desktop can attach.
  const inProcess = system?.panes?.backend === "pty";
  const [showAll, setShowAll] = useStoredFlag("em-pi.panes.showAll", false);
  const [query, setQuery] = useState("");
  const [needsOnly, setNeedsOnly] = useState(false);
  const [alibabaOnly, setAlibabaOnly] = useState(false);
  const [byProject, setByProject] = useStoredFlag("em-pi.panes.byProject", false);
  const listed = panes ? filterPanes(panes, showAll) : [];
  const waiting = listed.filter((p) => p.status === "attention").length;
  const onAlibaba = listed.filter((p) => p.context?.provider === ALIBABA).length;
  const narrowed = listed.filter((p) => (!needsOnly || p.status === "attention") && (!alibabaOnly || p.context?.provider === ALIBABA));
  const visible = sortPanes(searchPanes(narrowed, query));
  // A pane's Previous/Next arrows walk this very list, its filters and search included (the ids are the same on every render
  // unless the list itself changed, so the join is the cheap key to react to).
  const shown = visible.map((p) => p.paneId);
  const shownKey = shown.join("\n");
  useEffect(() => {
    rememberWalk(shownKey ? shown : []);
  }, [shownKey]);
  const filtering = query.trim() !== "";
  const filtered = needsOnly || alibabaOnly || filtering;
  const hiddenShellHits = panes && !showAll && !needsOnly && !alibabaOnly && filtering && visible.length === 0 ? searchPanes(panes, query).length : 0;
  // omp and Claude Code panes take /model; the list offers one pick for all of them that are shown.
  const modelTargets = visible.filter((p) => p.agent === "omp" || p.agent === "claude");

  return (
    <>
      <QuotaStrip screen="panes" />
      <SystemStrip />
      {panes && panes.some((p) => p.agent) && <StewardDesk panes={panes} />}
      {inProcess && (
        <section className="notice" aria-label="Panes run in this dashboard">
          <strong>Panes run inside this dashboard: tmux is not installed.</strong> They stop when it restarts, and no desktop terminal can attach. Install tmux to keep panes across restarts.
        </section>
      )}
      <div className="toolbar">
        <div className="chips">
          <button className="chip-btn" aria-pressed={!showAll} onClick={() => setShowAll(false)}>Agents</button>
          <button className="chip-btn" aria-pressed={showAll} onClick={() => setShowAll(true)}>All panes</button>
          {(waiting > 0 || needsOnly) && <button className="chip-btn" data-track="Needs you" aria-pressed={needsOnly} onClick={() => setNeedsOnly(!needsOnly)}>Needs you · {waiting}</button>}
          {(onAlibaba > 0 || alibabaOnly) && <button className="chip-btn" data-track="Alibaba panes" aria-pressed={alibabaOnly} onClick={() => setAlibabaOnly(!alibabaOnly)} title="Panes whose model comes from the Alibaba Token Plan">Alibaba · {onAlibaba}</button>}
          <button className="chip-btn" aria-pressed={byProject} onClick={() => setByProject(!byProject)} title="Gather the panes of one folder under its name">By project</button>
          {modelTargets.length > 0 && <BulkModel panes={modelTargets} onDone={reload} />}
          {filtered && <button type="button" className="chip-btn" onClick={() => (setNeedsOnly(false), setAlibabaOnly(false), setQuery(""))}>Clear filters</button>}
        </div>
        <a className="chip-btn open-project" href="#/projects">+ Project</a>
      </div>
      {(listed.length >= SEARCH_FROM || query !== "") && (
        <div className="toolbar">
          <input type="search" value={query} placeholder="Find a pane: name, project, words from it" aria-label="Find a pane" onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setQuery("")} />
          {filtering && <span className="sub" role="status">{visible.length} of {listed.length}</span>}
        </div>
      )}
      {error && <div className="error">Could not refresh: {error}</div>}
      {!panes && !error && <div className="notice">Loading panes…</div>}
      {panes && visible.length === 0 && (
        <div className="notice">
          {filtering ? `No pane matches "${query.trim()}".` : needsOnly ? "Nothing needs you right now." : alibabaOnly ? "No pane is on the Alibaba Token Plan." : showAll ? "No tmux panes found." : "No agent panes running."}
          {hiddenShellHits > 0 && (
            <div style={{ marginTop: 8 }}>
              <button type="button" className="chip-btn" data-track="Show shell panes" onClick={() => setShowAll(true)}>Show {hiddenShellHits} shell {hiddenShellHits === 1 ? "pane" : "panes"}</button>
            </div>
          )}
        </div>
      )}
      {byProject
        ? groupPanes(visible).map((g) => (
            <section key={g.key} className="pane-group" aria-label={g.title}>
              <h2 className="group-title">{g.title}<span className="sub">{g.panes.length}{g.waiting > 0 ? ` · ${g.waiting} need you` : ""}</span></h2>
              {g.panes.map((p) => <PaneCard key={p.paneId} pane={p} onChange={reload} />)}
            </section>
          ))
        : visible.map((p) => <PaneCard key={p.paneId} pane={p} onChange={reload} />)}
    </>
  );
}

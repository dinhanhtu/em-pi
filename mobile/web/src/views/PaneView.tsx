import { useMemo, useState } from "react";
import { parseAnsi } from "../ansi.ts";
import { findStarts } from "../find.ts";
import { post, upload } from "../api.ts";
import { usePoll, useStoredFlag, useStoredInt } from "../hooks.ts";
import { badPaneId, canApprove, MAX_BUMP, MIN_BUMP, otherWaitingNotice, paneGone, paneNeighbour, rexPane, sortPanes } from "../logic.ts";
import { NO_MODS, type Mods } from "../keys.ts";
import { consoleHash, explorerHash, gitHash, go, paneHash } from "../router.ts";
import { gitChipText, gitChipTitle } from "../git.ts";
import { walkOrder } from "../walk.ts";
import { flipPeek, readsTranscript } from "../peek.ts";
import { miniHint } from "../mini.ts";
import { useMini } from "../ui/useMini.ts";
import type { Pane, Queued, Screen as ScreenData } from "../types.ts";
import { AgentControls } from "../ui/AgentControls.tsx";
import { useAsk } from "../ui/AskBox.tsx";
import { useForward } from "../ui/useForward.ts";
import { FindBar } from "../ui/FindBar.tsx";
import { Composer, QuickKeys } from "../ui/Composer.tsx";
import { TranscriptBody } from "../ui/TranscriptBody.tsx";
import { READ_NEW_KEY, READ_OPEN_KEY } from "../ui/useReadOnOpen.ts";
import { OpenAgent } from "../ui/OpenAgent.tsx";
import { TermKeys } from "../ui/TermKeys.tsx";
import { ApprovalPanel } from "../ui/ApprovalPanel.tsx";
import { AskPanel } from "../ui/AskPanel.tsx";
import { PaneImages } from "../ui/PaneImages.tsx";
import { PaneName } from "../ui/PaneName.tsx";
import { BackIcon, PinIcon, WalkBackIcon, WalkNextIcon } from "../ui/icons.tsx";
import { PaneStatusBar } from "../ui/PaneStatusBar.tsx";
import { Steward } from "../ui/Steward.tsx";
import { BarSlotsProvider } from "../ui/barSlots.tsx";
import { PaneAccount } from "../ui/PaneAccount.tsx";
import { QueuePanel } from "../ui/QueuePanel.tsx";
import { Screen } from "../ui/Screen.tsx";

export function PaneView({ id, panes = null }: { id: string; panes?: Pane[] | null }) {
  const base = `/api/panes/${encodeURIComponent(id)}`;
  const [closed, setClosed] = useState(false); // once the pane is gone or the address is one the server never accepts, every poll would only fail again, and each failure reached the usage log
  const screen = usePoll<ScreenData>(closed ? null : `${base}/screen?lines=120&color=1`, 1500);
  // A rex block has no tmux session, so its agent menu offers Close only; the composer plus Keys is how it is typed into.
  const rex = rexPane(id);
  if (!closed && (paneGone(screen.error) || badPaneId(screen.error))) setClosed(true);
  const [message, setMessage] = useState<string | null>(null);
  const { ask, node } = useAsk();
  const [notice, setNotice] = useState<string | null>(null);
  const forward = useForward(id, ask, setMessage, setNotice);
  const clearScreen = async () => {
    if (!(await ask("Clear the screen? This also erases this pane's scrollback.", "clear the screen"))) return;
    void act(() => post(`${base}/clear`, {}));
  };
  const data = screen.data;
  const text = data?.lines ?? "";

  const act = async <T,>(run: () => Promise<T>): Promise<T | undefined> => {
    setMessage(null);
    try {
      const out = await run();
      screen.reload();
      return out;
    } catch (err) {
      setMessage((err as Error).message);
    }
  };
  const [finding, setFinding] = useState(false);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState({ index: -1, focus: 0 }); // -1: the last match, which is where the latest output is
  const visible = useMemo(() => parseAnsi(text).map((s) => s.text).join(""), [text]);
  const starts = useMemo(() => (finding ? findStarts(visible, query) : []), [finding, visible, query]);
  const current = starts.length === 0 ? 0 : at.index < 0 ? starts.length - 1 : Math.min(at.index, starts.length - 1);
  const step = (by: 1 | -1) => setAt((a) => ({ index: (current + by + starts.length) % starts.length, focus: a.focus + 1 }));
  const find = finding && query ? { starts, length: query.length, current, focus: at.focus } : undefined;
  const [wrap, setWrap] = useStoredFlag("screen-wrap", false);
  const [bump, setBump] = useStoredInt("screen-bump", 0); // the reader's text size, px more or less than the default
  const [keys, setKeys] = useStoredFlag("pane-keys", true); // the quick-key rows above the message box
  const [mods, setMods] = useState<Mods>(NO_MODS); // Ctrl / Alt armed for the next key
  const [readOnOpen] = useStoredFlag(READ_OPEN_KEY, true); // the steward settings hold these two switches; a pane is read on opening only when it needs you
  const [readNew] = useStoredFlag(READ_NEW_KEY, false);
  const [more, setMore] = useStoredFlag("pane-more", false); // the less-used toolbar buttons
  const { mini, mode, cycle } = useMini(); // compact layout for a small desktop window; folds the tool row into More
  const [backAfterSend, setBackAfterSend] = useStoredFlag("pane-back-after-send", false); // a message sent, back to the list: a third of sends were followed by Back within 5 s
  const leave = () => { if (backAfterSend) go("#/panes"); }; // also after an approval or ask answer: 14 of 20 Approve taps were followed by Back
  // An agent pane opens on its transcript; Screen is a peek that ends on leaving the pane (see peek.ts). The pane's current
  // session is followed so a new session replaces the old one; an agent with no session to read (Codex, Gemini...) shows its screen instead.
  const [peeking, setPeeking] = useState<string | null>(null);
  const transcript = readsTranscript(peeking, id);
  const wantsReading = !!data?.agent && transcript;
  const session = usePoll<{ id: string }>(wantsReading && !closed ? `${base}/session` : null, 5000);
  const reading = wantsReading && !(session.error && !session.data);
  const [later, setLater] = useState(false);
  const [togglesOpen, setTogglesOpen] = useState(false);
  const [namingOpen, setNamingOpen] = useState(false);
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [placesOpen, setPlacesOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [textOpen, setTextOpen] = useState(false);
  const queued = usePoll<{ items: Queued[] }>(data?.interactive ? `/api/queued?pane=${encodeURIComponent(id)}` : null, 10000);
  const waiting = queued.data?.items ?? [];
  // A long Console command that finished while you were away badges the Console chip until you open it.
  const consoleBadge = usePoll<{ pending: number }>(closed ? null : `${base}/console/badge`, 5000);
  const pendingConsole = consoleBadge.data?.pending ?? 0;
  const otherWaiting = otherWaitingNotice(panes, id);
  const ghost = usePoll<{ ghost: string | null }>(!closed && data?.interactive && (data.agent === "omp" || data.agent === "claude") ? `${base}/ghost` : null, 3000);
  // Walking the panes was the phone's most repeated move (Open pane and Back to panes, ~270 each a day): the header's
  // arrows take the next or the previous one in the order the list showed, so a look at each pane costs one tap a step.
  const walked = walkOrder().includes(id) ? walkOrder() : panes ? sortPanes(panes).map((p) => p.paneId) : [];
  const before = paneNeighbour(walked, id, -1);
  const after = paneNeighbour(walked, id, 1);

  if (paneGone(screen.error) || badPaneId(screen.error)) {
    return (
      <div className="pane">
        <header className="topbar">
          <button className="icon-btn" aria-label="Back to panes" onClick={() => go("#/panes")}><BackIcon /></button>
          <h1>{data?.name ?? data?.project ?? "Pane"}<small>{data?.label ?? id}</small></h1>
        </header>
        <div className="notice" role="alert">
          {badPaneId(screen.error) ? "This link's pane address is not one this dashboard uses, so no pane can answer it. Pick the pane from the list." : "This pane has closed: its agent or terminal ended, or tmux restarted."}
          <div className="actions" style={{ justifyContent: "center" }}><button className="primary" onClick={() => go("#/panes")} style={{ minHeight: 44 }}>Back to panes</button></div>
        </div>
      </div>
    );
  }

  const paneGit = panes?.find((p) => p.paneId === id)?.git;

  // The always-shown tools. Full width keeps them in a scroll row; a mini pane folds them into the More panel so
  // the row stops costing a line of its own.
  const primaryTools = (
    <>
      {before && <button className="icon-btn walk-btn" aria-label="Previous pane" title="Previous pane" data-track="Previous pane" onClick={() => go(paneHash(before))}><WalkBackIcon /></button>}
      {after && <button className="icon-btn walk-btn" aria-label="Next pane" title="Next pane" data-track="Next pane" onClick={() => go(paneHash(after))}><WalkNextIcon /></button>}
      {(() => {
        const open = (hash: string) => { setPlacesOpen(false); go(hash); };
        const consoleButton = <button onClick={() => open(consoleHash(id))} title={pendingConsole > 0 ? `${pendingConsole} finished command${pendingConsole > 1 ? "s" : ""} to read` : undefined} data-badge={pendingConsole > 0 || undefined}>Console{pendingConsole > 0 ? ` (${pendingConsole})` : ""}</button>;
        const gitButton = <button className="git-chip" data-track="Git" title={gitChipTitle(paneGit)} onClick={() => open(gitHash(id))}><span>{gitChipText(paneGit)}</span></button>;
        const explorerButton = <button data-track="Explorer" onClick={() => open(explorerHash(id))}>Explorer</button>;
        // Three links to other screens share one slot; the unread-command badge stays visible on the shut chip.
        if (placesOpen) return <>{consoleButton}{gitButton}{explorerButton}</>;
        return <button aria-expanded={false} aria-label="Console, Git and Explorer. Tap to choose" title={gitChipTitle(paneGit)} data-badge={pendingConsole > 0 || undefined} onClick={() => setPlacesOpen(true)}>Console{pendingConsole > 0 ? ` (${pendingConsole})` : ""} · Git · Explorer {"\u25be"}</button>;
      })()}
      {(() => {
        const searchButton = !reading ? <button aria-pressed={finding} onClick={() => { setFinding((f) => !f); setAlertsOpen(false); }}>Search</button> : null;
        const notifyButton = data && (data.agent || !data.launch)
          ? <button aria-pressed={data.watching} title={data.agent ? "One notification when its current run ends" : "One notification when this command ends"} onClick={() => { setAlertsOpen(false); void act(() => post(`${base}/watch`, { on: !data.watching })); }}>{data.watching ? "Watching" : "Notify"}</button>
          : null;
        if (!searchButton || !notifyButton) return searchButton ?? notifyButton;
        // Both are switches, so the shut chip reads as on when either is.
        if (alertsOpen) return <>{searchButton}{notifyButton}</>;
        return <button aria-pressed={finding || data!.watching} aria-expanded={false} aria-label="Search and Notify. Tap to change" onClick={() => setAlertsOpen(true)}>Search · {data!.watching ? "Watching" : "Notify"} {"\u25be"}</button>;
      })()}
      {(() => {
        const hasLater = !!data?.interactive;
        const hasKeys = !!(data?.interactive || data?.launch === "shell");
        const laterButton = <button aria-expanded={later} aria-pressed={later || waiting.length > 0} title="Messages sent later, when the agent is idle" onClick={() => { setLater(!later); setTogglesOpen(false); }}>{waiting.length > 0 ? `Later (${waiting.length})` : "Later"}</button>;
        const keysButton = <button aria-pressed={keys} onClick={() => { setKeys(!keys); setTogglesOpen(false); }}>Keys</button>;
        if (!hasLater || !hasKeys) return hasLater ? laterButton : hasKeys ? keysButton : null;
        // Two on/off switches for the rows around the message box share one slot: shut it lights up when either is on, a tap shows both, and flipping one shuts it again.
        if (togglesOpen) return <>{keysButton}{laterButton}</>;
        return <button aria-expanded={false} aria-pressed={keys || later || waiting.length > 0} aria-label="Keys and Later. Tap to change" onClick={() => setTogglesOpen(true)}>Keys · Later{waiting.length > 0 ? ` (${waiting.length})` : ""} {"\u25be"}</button>;
      })()}
    </>
  );
  return (
    <BarSlotsProvider>
    <div className={mini ? "pane pane-mini" : "pane"}>
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to panes" onClick={() => go("#/panes")}><BackIcon /></button>
        <h1>{data?.name ?? data?.project ?? "Pane"}<small>{data?.label ?? id}</small></h1>
        {data && (
          <button className="icon-btn" aria-label={data.pinnedAt !== null ? "Unpin pane" : "Pin pane to the top of the list"} title={data.pinnedAt !== null ? "Unpin" : "Pin to the top"} aria-pressed={data.pinnedAt !== null} onClick={() => void act(() => post(`${base}/pin`, { pinned: data.pinnedAt === null }))}><PinIcon /></button>
        )}
        {data?.agent && <button onClick={() => setPeeking(flipPeek(peeking, id))}>{transcript ? "Screen" : "Transcript"}</button>}
        {/* A mini pane has no tool row of its own: Tools sits up here and opens the panel below. */}
        {mini && <button aria-expanded={more} aria-pressed={more} onClick={() => setMore(!more)}>{more ? "Less" : "Tools"}</button>}
      </header>
      {(screen.error || message) && <div className="error" role="alert">{message ?? screen.error}</div>}
      {(!mini || more) && (
      <div className="pane-tools">
        {!mini && (
          <div className="pane-tools-row">
            <div className="pane-tools-scroll">{primaryTools}</div>
            <button aria-expanded={more} aria-pressed={more} onClick={() => setMore(!more)}>{more ? "Less" : "More"}</button>
          </div>
        )}
        {more && (
          <div className="pane-more">
            {mini && primaryTools}
            {(() => {
              const miniButton = <button aria-pressed={mini} title={miniHint(mode, mini)} onClick={() => { cycle(); setLayoutOpen(false); }}>Mini</button>;
              if (reading) return miniButton;
              const wrapButton = <button aria-pressed={wrap} onClick={() => { setWrap(!wrap); setLayoutOpen(false); }}>{wrap ? "Fit" : "Wrap"}</button>;
              // How the pane is laid out: one slot, a tap shows both switches, and flipping one shuts it again.
              if (layoutOpen) return <>{miniButton}{wrapButton}</>;
              return <button aria-expanded={false} aria-pressed={mini || wrap} aria-label="Mini and Wrap. Tap to change" onClick={() => setLayoutOpen(true)}>Mini · Wrap {"\u25be"}</button>;
            })()}
            {data && (namingOpen ? (
              <>
                <button aria-pressed={backAfterSend} title="After a message is sent or a prompt answered, return to the pane list" onClick={() => { setBackAfterSend(!backAfterSend); setNamingOpen(false); }}>Back after send</button>
                <PaneName name={data.name ?? ""} onClose={() => setNamingOpen(false)} onSave={(next) => act(() => post(`${base}/name`, { name: next }))} />
              </>
            ) : (
              <button aria-expanded={false} aria-pressed={backAfterSend} aria-label="Back after send and Name. Tap to change" onClick={() => setNamingOpen(true)}>Back after send · {data.name ? "Rename" : "Name"} {"\u25be"}</button>
            ))}
            {!reading && (textOpen ? (
              // Sizing takes several taps, so unlike the other pairs it stays open until closed.
              <span className="text-size" role="group" aria-label="Text size">
                <button aria-label="Smaller text" disabled={bump <= MIN_BUMP} onClick={() => setBump(bump - 1)}>A{"\u2212"}</button>
                <button aria-label="Larger text" disabled={bump >= MAX_BUMP} onClick={() => setBump(bump + 1)}>A+</button>
                {bump !== 0 && <button aria-label="Default text size" onClick={() => setBump(0)}>Reset</button>}
                <button aria-label="Done with text size" onClick={() => setTextOpen(false)}>{"\u00d7"}</button>
              </span>
            ) : (
              <button aria-expanded={false} aria-pressed={bump !== 0} aria-label="Text size. Tap to change" onClick={() => setTextOpen(true)}>A{"\u2212"} A+{bump !== 0 ? ` (${bump > 0 ? "+" : ""}${bump})` : ""} {"\u25be"}</button>
            ))}
            {(() => {
              const clearButton = !reading && (data?.agent || data?.launch === "shell")
                ? <button onClick={() => { setSessionOpen(false); void clearScreen(); }}>Clear</button>
                : null;
              const controls = data?.agent
                ? <AgentControls agent={data.agent} closeOnly={rex} onDone={() => setSessionOpen(false)} onAct={(path) => act(() => post<{ paneClosed?: boolean }>(`${base}/${path}`, {}))} />
                : null;
              if (!clearButton || !controls) return clearButton ?? controls;
              // The screen and session resets are rarely wanted: one slot until tapped. Session is itself a menu, so the pair shuts when that menu does.
              if (sessionOpen) return <>{clearButton}{controls}</>;
              return <button aria-expanded={false} aria-label="Clear and Session. Tap to change" onClick={() => setSessionOpen(true)}>Clear · Session {"\u25be"}</button>;
            })()}
          </div>
        )}
      </div>
      )}
      {later && data?.interactive && <QueuePanel paneId={id} items={waiting} reload={queued.reload} />}
      {otherWaiting && (
        <a className="other-waiting" href={otherWaiting.href} data-track="Open the pane that is waiting">
          <span className="dot" aria-hidden="true" />
          <span className="other-waiting-text">{otherWaiting.label}</span>
          <span className="other-waiting-go" aria-hidden="true">Open</span>
        </a>
      )}
      {data?.interactive && (data.agent ? <Steward paneId={id} name={data.name ?? data.project} status={data.agentStatus} since={data.since} runStart={data.runStart} git={paneGit} /> : <PaneStatusBar status={data.agentStatus} since={data.since} runStart={data.runStart} />)}
      {reading ? (
        session.data ? <>{!(data?.interactive && data.agent) && <PaneAccount paneId={id} />}<TranscriptBody key={session.data.id} id={session.data.id} live readOnOpen={readOnOpen && data.agentStatus === "attention"} readNew={readNew} /></> : <div className="notice screen-wrap">{session.error ?? "Finding this pane's session…"}</div>
      ) : (
        <>
          {finding && <FindBar query={query} onQuery={(q) => { setQuery(q); setAt((a) => ({ index: -1, focus: a.focus + 1 })); }} count={starts.length} index={current} onStep={step} onClose={() => setFinding(false)} />}
          <Screen text={text} wrap={wrap} bump={bump} find={find} />
        </>
      )}
      {data?.agent && !reading && <PaneImages paneId={id} />}
      {data?.interactive ? (
        <>
          {canApprove(data.agent) && <ApprovalPanel paneId={id} onAnswered={leave} />}
          {(data.agent === "omp" || data.agent === "claude") && <AskPanel paneId={id} onAnswered={leave} />}
          {notice && <div className="notice" role="status">{notice}</div>}
          <Composer keyRow={keys ? (slots) => <QuickKeys key={id} padKey={id} mods={mods} onMods={setMods} onKey={(key) => { setMods(NO_MODS); return act(() => post(`${base}/key`, { key })); }} {...slots} /> : undefined} draftKey={`draft:${id}:${data.project}`} modeKey={id} ghost={ghost.data?.ghost ?? null} onSend={async (text) => { setNotice(null); const fwd = await forward(text); if (fwd) return fwd === "sent" ? undefined : false; if ((await act(() => post(`${base}/send`, { text }))) !== undefined) leave(); }} onAttach={async (file, name, isImage) => (await upload<{ path: string }>(isImage ? `${base}/image` : `${base}/file?name=${encodeURIComponent(name)}`, file)).path} working={data.busy} onStop={() => void act(() => post(`${base}/key`, { key: "Escape" }))} project={data.project} mods={keys ? mods : NO_MODS} onModKey={(key) => { setMods(NO_MODS); void act(() => post(`${base}/key`, { key })); }} />
        </>
      ) : (
        data && (data.launch ? (
          <>
            {data.launch === "shell" && (
              <>
                <Composer shell keyRow={keys ? (slots) => <TermKeys paneId={id} mods={mods} onMods={setMods} {...slots} /> : undefined} draftKey={`cmd:${id}`} onSend={(line) => act(() => post(`${base}/termkey`, { line }))} working={false} onStop={() => {}} mods={keys ? mods : NO_MODS} onModKey={(key) => { setMods(NO_MODS); void act(() => post(`${base}/termkey`, { key })); }} />
              </>
            )}
            <OpenAgent where={data.launch} onOpen={(agent, model) => act(() => post(`${base}/open`, { agent, model: model ?? undefined }))} />
          </>
        ) : <div className="readonly">This pane is not running an agent: view only.</div>)
      )}
      {node}
    </div>
    </BarSlotsProvider>
  );
}

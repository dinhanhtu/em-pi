import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { del, get, post } from "../api.ts";
import { canHighlight, findRanges, paint, reveal } from "../highlight.ts";
import { groupEntries, mergeLatest, pinSnippet, scrollEnds, splitLabel, totalsLabel } from "../logic.ts";
import type { Entry, Hit, Pin, SessionRow } from "../types.ts";
import { Bubble, ToolGroup } from "./Bubbles.tsx";
import { CopyAll } from "./CopyAll.tsx";
import { PinsPanel } from "./PinsPanel.tsx";
import { MatchBar } from "./MatchBar.tsx";
import { SelectBar } from "./SelectBar.tsx";
import { TranscriptSearch } from "./TranscriptSearch.tsx";
import { SubAgents } from "./SubAgents.tsx";

export interface Page {
  project: string;
  title: string;
  agent?: string;
  agentName?: string;
  parent?: { id: string; title: string };
  totals?: { cost: number | null; tokens: number; own?: number; subagents?: number };
  children?: SessionRow[];
  entries: Entry[];
  cursor: number | null;
  next?: number | null; // reading forward from the start: where the messages after these begin
}

type Mode = "replace" | "older" | "merge" | "start" | "later";

/** One session's transcript: totals, sub-agents and messages. `live` keeps adding new messages while it is open. */
export function TranscriptBody({ id, live = false, jump, onPage }: { id: string; live?: boolean; jump?: { at: number; hit: string }; onPage?: (p: Page) => void }) {
  const [page, setPage] = useState<Page | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [away, setAway] = useState(false);
  const [down, setDown] = useState(false); // scrolled away from the oldest message shown
  const [later, setLater] = useState<number | null>(null); // the view starts at the session's first message and the rest is not loaded yet
  // While selecting, new messages are not added and the view does not follow the end: either would move or drop the selection.
  const [searching, setSearching] = useState(false);
  const [pins, setPins] = useState<Pin[]>([]);
  const [showPins, setShowPins] = useState(false);
  const [hitId, setHitId] = useState<string | null>(null); // the message a search result opened, marked
  const [matchQuery, setMatchQuery] = useState<string | null>(null); // the word a search result was opened for: marked in every loaded message
  const [matches, setMatches] = useState<Range[]>([]);
  const [matchAt, setMatchAt] = useState(0);
  const [selecting, setSelecting] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const restore = useRef<number | null>(null); // scrollHeight before older messages were added
  const toTop = useRef(false); // the first messages were just loaded: show them from their first line
  const inflight = useRef(false);
  const stepped = useRef(false); // the reader moved to another match, so a reload keeps their place
  const autoLoads = useRef(0);
  const current = useRef(id); // the session shown now: a slow reply for the previous one is dropped
  const jumpRef = useRef(jump); // opened at a message: the first load starts there
  jumpRef.current = jump;
  const onPageRef = useRef(onPage);
  onPageRef.current = onPage;

  /** `at` is the cursor: the byte before which older messages are read, or (start, later) after which the next ones are. */
  const load = useCallback(async (at: number | null, mode: Mode) => {
    if (inflight.current) return;
    inflight.current = true;
    if (mode !== "merge") {
      setBusy(true);
      setError(null);
    }
    try {
      const q = new URLSearchParams({ limit: "40" });
      if (mode === "start" || mode === "later") q.set("after", String(at ?? 0));
      else if (at !== null) q.set("before", String(at));
      const next = await get<Page>(`/api/sessions/${id}?${q}`);
      if (current.current !== id) return;
      if (mode === "merge") {
        setPage((old) => (old ? { ...next, cursor: old.cursor } : next)); // keep how far back the reader has paged
        setEntries((old) => mergeLatest(old, next.entries));
      } else if (mode === "later") {
        setEntries((old) => [...old, ...next.entries.filter((e) => !old.some((o) => o.id === e.id))]);
        setLater(next.next ?? null);
      } else if (mode === "start") {
        setPage(next);
        setLater(next.next ?? null);
        setEntries(next.entries);
        pinned.current = false;
        toTop.current = true;
      } else {
        setPage(next);
        if (mode === "replace") setLater(null);
        if (mode === "replace") pinned.current = true;
        else if (!pinned.current) restore.current = box.current?.scrollHeight ?? 0; // a reader at the end stays there
        setEntries((old) => (mode === "replace" ? next.entries : [...next.entries, ...old]));
      }
      onPageRef.current?.(next);
    } catch (err) {
      if (mode !== "merge") setError((err as Error).message);
    } finally {
      inflight.current = false;
      setBusy(false);
    }
  }, [id]);

  useEffect(() => {
    current.current = id;
    inflight.current = false;
    setEntries([]);
    setLater(null);
    setHitId(null);
    setMatchQuery(null);
    setSearching(false);
    setShowPins(false);
    setPins([]);
    autoLoads.current = 0;
    const to = jumpRef.current;
    if (to) {
      setHitId(to.hit);
      void load(to.at, "start");
    } else void load(null, "replace");
  }, [load, id]);

  useEffect(() => {
    if (!live || selecting || later !== null) return; // the newest messages would replace the first ones
    const t = setInterval(() => document.visibilityState === "visible" && void load(null, "merge"), 4000);
    return () => clearInterval(t);
  }, [live, selecting, later, load]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    if (toTop.current) {
      el.scrollTop = 0;
      toTop.current = false;
    } else if (restore.current !== null) {
      el.scrollTop = el.scrollHeight - restore.current;
      restore.current = null;
    } else if (pinned.current) el.scrollTop = el.scrollHeight;
  }, [entries]);

  // A newest page made only of tool calls shows nothing readable: page back a few times to reach real messages.
  useEffect(() => {
    const messages = entries.filter((e) => e.kind === "user" || e.kind === "assistant").length;
    if (busy || page?.cursor == null || messages >= 6 || autoLoads.current >= 5) return;
    autoLoads.current++;
    void load(page.cursor, "older");
  }, [busy, page, entries, load]);

  const onScroll = () => {
    const el = box.current!;
    const ends = scrollEnds(el.scrollTop, el.scrollHeight, el.clientHeight);
    pinned.current = ends.atBottom;
    setAway(!ends.atBottom);
    setDown(!ends.atTop);
  };
  // Older messages not loaded: go to the session's real first message, not just the oldest one loaded.
  const top = () => (page?.cursor != null ? void load(0, "start") : void (box.current!.scrollTop = 0));
  // Images load after the text and push the end away: stay at the end if the reader was there.
  const keepPinned = () => {
    const el = box.current;
    if (el && pinned.current && !selecting) el.scrollTop = el.scrollHeight;
  };
  const startSelecting = () => {
    pinned.current = false;
    setPickError(null);
    setSelecting(true);
  };
  const stopSelecting = () => {
    window.getSelection()?.removeAllRanges();
    setPickError(null);
    setSelecting(false);
    if (live && later === null) void load(null, "merge"); // catch up on what came meanwhile
  };
  useEffect(() => {
    let live = true;
    get<{ pins: Pin[] }>(`/api/pins?session=${encodeURIComponent(id)}`).then((r) => live && setPins(r.pins), () => {});
    return () => {
      live = false;
    };
  }, [id]);

  const togglePin = async (e: Entry) => {
    const was = pins.find((p) => p.id === e.id);
    try {
      if (was) {
        await del(`/api/pins?session=${encodeURIComponent(id)}&id=${encodeURIComponent(e.id)}`);
        setPins((old) => old.filter((p) => p.id !== e.id));
      } else if (e.at !== undefined && e.kind !== "marker") {
        await post("/api/pins", { session: id, id: e.id, at: e.at, ts: e.ts, kind: e.kind, snippet: pinSnippet(e), project: page?.project, title: page?.title });
        const r = await get<{ pins: Pin[] }>(`/api/pins?session=${encodeURIComponent(id)}`);
        setPins(r.pins);
      }
    } catch (err) {
      window.alert((err as Error).message);
    }
  };
  const pinOf = (e: Entry) => ({ on: pins.some((p) => p.id === e.id), toggle: () => void togglePin(e) });
  const unpin = (p: Pin) => void togglePin({ id: p.id } as Entry);

  const pick = (hit: Pick<Hit, "id" | "at">, query?: string) => {
    setSearching(false);
    setShowPins(false);
    setHitId(hit.id);
    setMatchQuery(query && canHighlight() ? query : null);
    stepped.current = false;
    void load(hit.at, "start"); // the session read from that message, with what is older behind Load earlier
  };
  // Every loaded message is searched again whenever more are loaded. Until the reader steps, the current match is the first one in the opened message.
  useLayoutEffect(() => {
    const root = box.current;
    const found = root && matchQuery ? findRanges(root, matchQuery) : [];
    setMatches(found);
    setMatchAt((i) => {
      if (stepped.current) return Math.min(Math.max(i, 0), Math.max(found.length - 1, 0));
      const opened = root?.querySelector(".hit");
      const first = opened ? found.findIndex((r) => opened.contains(r.startContainer)) : -1;
      return Math.max(first, 0);
    });
  }, [entries, matchQuery]);
  useEffect(() => {
    paint(matches, matchAt);
    return () => paint([], 0);
  }, [matches, matchAt]);
  const step = (by: -1 | 1) => {
    stepped.current = true;
    const next = (matchAt + by + matches.length) % matches.length;
    setMatchAt(next);
    if (matches[next]) reveal(matches[next]!);
  };

  const latest = () => {
    setHitId(null);
    setMatchQuery(null);
    pinned.current = true;
    autoLoads.current = 0;
    void load(null, "replace");
  };

  return (
    <div className="transcript">
      {selecting && (
        <>
          {pickError && <div className="error" role="alert">{pickError}</div>}
          <SelectBar onAll={() => { setPickError(null); if (box.current) window.getSelection()?.selectAllChildren(box.current); }} onDone={stopSelecting} onError={setPickError} />
        </>
      )}
      {page?.parent && (
        <a className="totals-bar parent-link" href={`#/session/${page.parent.id}`}>
          {page.agentName ? `${page.agentName} sub-agent` : "Sub-agent"} of · {page.parent.title}
        </a>
      )}
      {page?.totals && page.totals.tokens > 0 && (
        <div className="totals-bar">
          Session total · {totalsLabel(page.totals)}
          {splitLabel(page.totals) && <div className="sub">{splitLabel(page.totals)}</div>}
        </div>
      )}
      {!!page?.children?.length && <div className="totals-bar"><SubAgents rows={page.children} /></div>}
      {matchQuery && <MatchBar query={matchQuery} index={Math.max(matchAt, 0)} count={matches.length} onStep={step} onClear={() => setMatchQuery(null)} />}
      <div className="content" ref={box} onScroll={onScroll} onLoadCapture={keepPinned}>
        {error && <div className="error" role="alert">Could not load transcript: {error}</div>}
        {entries.length > 0 && !selecting && <CopyAll key={id} id={id}>{pins.length > 0 && <button className="chip-btn" onClick={() => setShowPins(true)}>Pinned {pins.length}</button>}</CopyAll>}
        {page?.cursor != null && <button className="chip-btn" style={{ width: "100%", marginBottom: 8 }} disabled={busy} onClick={() => load(page.cursor, "older")}>Load earlier</button>}
        {groupEntries(entries).map((b) => (b.type === "tools" ? <ToolGroup key={b.entries[0]!.id} entries={b.entries} hitId={hitId} pinOf={pinOf} /> : <Bubble key={b.entry.id} e={b.entry} hit={b.entry.id === hitId} pin={pinOf(b.entry)} />))}
        {later !== null && <button className="chip-btn" style={{ width: "100%", marginTop: 8 }} disabled={busy} onClick={() => load(later, "later")}>Load later</button>}
        {page && entries.length === 0 && <div className="notice">Nothing to show yet.</div>}
        {busy && entries.length === 0 && <div className="notice">Loading…</div>}
      </div>
      {!selecting && entries.length > 0 && (
        <div className="float-row">
          {(down || page?.cursor != null) && <button className="latest" disabled={busy} onClick={top}>Top</button>}
          <button className="latest" onClick={() => setSearching(true)}>Search</button>
          <button className="latest" onClick={startSelecting}>Select</button>
        </div>
      )}
      <PinsPanel pins={pins} open={showPins} onClose={() => setShowPins(false)} onPick={pick} onUnpin={unpin} />
      <TranscriptSearch key={id} id={id} open={searching} onClose={() => setSearching(false)} onPick={pick} />
      {(away || later !== null) && !selecting && <button className="latest primary" onClick={latest}>Latest</button>}
    </div>
  );
}

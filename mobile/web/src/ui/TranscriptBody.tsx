import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { get } from "../api.ts";
import { canHighlight } from "../highlight.ts";
import { groupEntries, mergeLatest, olderOnTop, scrollEnds, sessionGone } from "../logic.ts";
import type { ViCtl } from "../translateLogic.ts";
import { forgetSpot, rememberSpot, spotOf, type Spot } from "../scrollMemory.ts";
import type { Entry, Hit, Jump, SessionRow } from "../types.ts";
import { Bubble, ToolGroup } from "./Bubbles.tsx";
import { CopyAll } from "./CopyAll.tsx";
import { PinsPanel } from "./PinsPanel.tsx";
import { MatchBar } from "./MatchBar.tsx";
import { SelectBar } from "./SelectBar.tsx";
import { TranscriptSearch } from "./TranscriptSearch.tsx";
import { TranscriptBar } from "./TranscriptBar.tsx";
import { useMatches } from "./useMatches.ts";
import { usePins } from "./usePins.ts";
import { useReadNew, useReadOnOpen } from "./useReadOnOpen.ts";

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

/** How many older pages a return to a reading spot may pull before giving up on finding the message. */
const SEEK_PAGES = 12;

/** The message the top of the view is showing, and how far below the top its first line sits (negative: the
 * message runs off the top of the screen). Blocks without a message id — the copy row, *Load earlier* — are
 * not a place to come back to. */
function anchorOf(el: HTMLElement): Spot | null {
  const top = el.getBoundingClientRect().top;
  for (const child of Array.from(el.children)) {
    const r = child.getBoundingClientRect();
    if (r.bottom <= top + 1) continue; // scrolled past entirely
    const mid = child.getAttribute("data-mid") ?? child.querySelector("[data-mid]")?.getAttribute("data-mid") ?? null;
    if (!mid) continue;
    return { id: mid, offset: Math.round(r.top - top) };
  }
  return null;
}

/** Scroll so the message `id` sits `offset` pixels below the top of the view. A message inside a collapsed tool
 * group lands on the group. False when the message is not in the loaded text. */
function placeSpot(el: HTMLElement, want: Spot): boolean {
  let node: Element | null = null;
  for (const n of Array.from(el.querySelectorAll("[data-mid]"))) if (n.getAttribute("data-mid") === want.id) { node = n; break; }
  if (!node) return false;
  let block: HTMLElement = node as HTMLElement;
  while (block.parentElement && block.parentElement !== el) block = block.parentElement;
  el.scrollTop += block.getBoundingClientRect().top - el.getBoundingClientRect().top - want.offset;
  return true;
}

/** One session's transcript: totals, sub-agents and messages. `live` keeps adding new messages while it is open; `readOnOpen` reads the last one aloud once and `readNew` reads each one that arrives after. */
export function TranscriptBody({ id, live = false, jump, onPage, readOnOpen = false, readNew = false, vi }: { id: string; live?: boolean; jump?: Jump; onPage?: (p: Page) => void; readOnOpen?: boolean; readNew?: boolean; vi?: ViCtl }) {
  const [page, setPage] = useState<Page | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [away, setAway] = useState(false);
  const [down, setDown] = useState(false); // scrolled away from the oldest message shown
  const [later, setLater] = useState<number | null>(null); // the view starts at the session's first message and the rest is not loaded yet
  // While selecting, new messages are not added and the view does not follow the end: either would move or drop the selection.
  const [searching, setSearching] = useState(false);
  const [showPins, setShowPins] = useState(false);
  const [hitId, setHitId] = useState<string | null>(null); // the message a search result opened, marked
  const [matchQuery, setMatchQuery] = useState<string | null>(null); // the word a search result was opened for: marked in every loaded message
  const [selecting, setSelecting] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);
  const [gone, setGone] = useState(false); // the session file is no longer there: live reading stops asking for it
  const box = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const restore = useRef<number | null>(null); // scrollHeight before older messages were added
  const toTop = useRef(false); // the first messages were just loaded: show them from their first line
  const inflight = useRef(false);
  const autoLoads = useRef(0);
  const seek = useRef<Spot | null>(null); // reopened where it was left reading: that message, until it shows again
  const seekLoads = useRef(0);
  const current = useRef(id); // the session shown now: a slow reply for the previous one is dropped
  const jumpRef = useRef(jump); // opened at a message: the first load starts there
  jumpRef.current = jump;
  const onPageRef = useRef(onPage);
  onPageRef.current = onPage;
  useReadOnOpen(readOnOpen && !jump, page !== null, entries); // not when a search result opened a message: that one is the point
  useReadNew(readNew && live, page !== null, entries);

  /** `at` is the cursor: the byte before which older messages are read, or (start, later) after which the next ones are. */
  const load = useCallback(async (at: number | null, mode: Mode) => {
    if (inflight.current) return;
    inflight.current = true;
    if (mode === "start") seek.current = null; // a jump to a search hit or the session's start is where the reader wants to be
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
        if (mode === "replace") pinned.current = seek.current === null; // a return to a spot must not jump to the end
        else if (!pinned.current) restore.current = box.current?.scrollHeight ?? 0; // a reader at the end stays there
        setEntries((old) => (mode === "replace" ? next.entries : [...next.entries, ...old]));
      }
      onPageRef.current?.(next);
    } catch (err) {
      if (sessionGone(err)) setGone(true);
      if (mode !== "merge") setError((err as Error).message);
    } finally {
      inflight.current = false;
      setBusy(false);
    }
  }, [id]);

  useEffect(() => {
    current.current = id;
    inflight.current = false;
    setGone(false);
    setEntries([]);
    setLater(null);
    setHitId(null);
    setMatchQuery(null);
    setSearching(false);
    setShowPins(false);
    autoLoads.current = 0;
    const to = jumpRef.current;
    if (to) {
      setHitId(to.hit);
      if (to.q && canHighlight()) setMatchQuery(to.q);
      void load(to.at, "start");
    } else {
      seek.current = spotOf(id); // where this transcript was left being read, while that is still fresh
      seekLoads.current = 0;
      void load(null, "replace");
    }
  }, [load, id]);

  useEffect(() => {
    if (!live || selecting || later !== null || gone) return; // the newest messages would replace the first ones; a gone session never answers again
    const t = setInterval(() => document.visibilityState === "visible" && void load(null, "merge"), 4000);
    return () => clearInterval(t);
  }, [live, selecting, later, gone, load]);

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

  // A transcript reopened where it was left being read: page back until that message shows, then put it where it
  // was. The `older` load holds the view still while each page lands above it.
  useLayoutEffect(() => {
    const want = seek.current;
    if (!want || busy || entries.length === 0) return;
    if (entries.some((e) => e.id === want.id)) {
      seek.current = null;
      const el = box.current;
      if (el && !placeSpot(el, want)) pinned.current = true; // the block vanished between render and here
    } else if (page?.cursor != null && seekLoads.current < SEEK_PAGES) {
      seekLoads.current++;
      void load(page.cursor, "older");
    } else if (page?.cursor == null) {
      seek.current = null; // the whole session is loaded and the message is not in it: start at the newest again
      pinned.current = true;
      const el = box.current;
      if (el) el.scrollTop = el.scrollHeight;
    } else {
      seek.current = null; // too far back to chase: stay at the oldest page reached
    }
  }, [busy, entries, page, load]);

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
    // Where the reading stopped is remembered for the next visit; a reader at the newest message asks for nothing.
    if (!seek.current && !selecting) {
      if (ends.atBottom) forgetSpot(id);
      else {
        const a = anchorOf(el);
        if (a) rememberSpot(id, a);
      }
    }
    // Reaching the top of what is loaded reads on backwards by itself: a long session is scrolled through, not tapped
    // page by page (*Load earlier* stays for a reader who never reaches the top, e.g. a live pane).
    const older = olderOnTop(ends, { cursor: page?.cursor ?? null, busy, selecting, gone });
    if (older !== null) void load(older, "older");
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
    if (live && later === null && !gone) void load(null, "merge"); // catch up on what came meanwhile
  };
  const { pins, pinOf, unpin } = usePins(id, { project: page?.project, title: page?.title });
  const found = useMatches(box, entries, matchQuery);

  const pick = (hit: Pick<Hit, "id" | "at">, query?: string) => {
    setSearching(false);
    setShowPins(false);
    setHitId(hit.id);
    setMatchQuery(query && canHighlight() ? query : null);
    found.reset();
    void load(hit.at, "start"); // the session read from that message, with what is older behind Load earlier
  };
  const latest = () => {
    setHitId(null);
    setMatchQuery(null);
    seek.current = null;
    forgetSpot(id);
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
        <a className="parent-link" href={`#/session/${page.parent.id}`}>
          {page.agentName ? `${page.agentName} sub-agent` : "Sub-agent"} of · {page.parent.title}
        </a>
      )}
      {!selecting && entries.length > 0 && (
        <TranscriptBar totals={page?.totals} children={page?.children} canTop={down || page?.cursor != null} busy={busy} pins={pins.length} onPins={() => setShowPins(true)} onSearch={() => setSearching(true)} onSelect={startSelecting} onTop={top} />
      )}
      {matchQuery && <MatchBar query={matchQuery} index={Math.max(found.at, 0)} count={found.matches.length} onStep={found.step} onClear={() => setMatchQuery(null)} />}
      <div className="content" ref={box} onScroll={onScroll} onLoadCapture={keepPinned}>
        {error && <div className="error" role="alert">Could not load transcript: {error}</div>}
        {entries.length > 0 && !selecting && <CopyAll key={id} id={id}>{pins.length > 0 && <button className="chip-btn" onClick={() => setShowPins(true)}>Pinned {pins.length}</button>}</CopyAll>}
        {page?.cursor != null && <button className="chip-btn" style={{ width: "100%", marginBottom: 8 }} disabled={busy} onClick={() => load(page.cursor, "older")}>Load earlier</button>}
        {groupEntries(entries).map((b) => (b.type === "tools" ? <ToolGroup key={b.entries[0]!.id} entries={b.entries} hitId={hitId} pinOf={pinOf} /> : <Bubble key={b.entry.id} e={b.entry} hit={b.entry.id === hitId} pin={pinOf(b.entry)} vi={vi} />))}
        {gone && entries.length > 0 && <div className="notice">This session is no longer there — these are its last messages.</div>}
        {later !== null && <button className="chip-btn" style={{ width: "100%", marginTop: 8 }} disabled={busy} onClick={() => load(later, "later")}>Load later</button>}
        {page && entries.length === 0 && <div className="notice">Nothing to show yet.</div>}
        {busy && entries.length === 0 && <div className="notice">Loading…</div>}
      </div>
      <PinsPanel pins={pins} open={showPins} onClose={() => setShowPins(false)} onPick={pick} onUnpin={unpin} />
      <TranscriptSearch key={id} id={id} open={searching} onClose={() => setSearching(false)} onPick={pick} />
      {(away || later !== null) && !selecting && <button className="latest primary" onClick={latest}>Latest</button>}
    </div>
  );
}

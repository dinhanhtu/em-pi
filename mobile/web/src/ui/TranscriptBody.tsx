import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { get } from "../api.ts";
import { groupEntries, mergeLatest, scrollEnds, splitLabel, totalsLabel } from "../logic.ts";
import type { Entry, SessionRow } from "../types.ts";
import { Bubble, ToolGroup } from "./Bubbles.tsx";
import { SelectBar } from "./SelectBar.tsx";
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
}

type Mode = "replace" | "older" | "merge";

/** One session's transcript: totals, sub-agents and messages. `live` keeps adding new messages while it is open. */
export function TranscriptBody({ id, live = false, onPage }: { id: string; live?: boolean; onPage?: (p: Page) => void }) {
  const [page, setPage] = useState<Page | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [away, setAway] = useState(false);
  const [down, setDown] = useState(false); // scrolled away from the oldest message shown
  // While selecting, new messages are not added and the view does not follow the end: either would move or drop the selection.
  const [selecting, setSelecting] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const restore = useRef<number | null>(null); // scrollHeight before older messages were added
  const inflight = useRef(false);
  const autoLoads = useRef(0);
  const current = useRef(id); // the session shown now: a slow reply for the previous one is dropped
  const onPageRef = useRef(onPage);
  onPageRef.current = onPage;

  const load = useCallback(async (before: number | null, mode: Mode) => {
    if (inflight.current) return;
    inflight.current = true;
    if (mode !== "merge") {
      setBusy(true);
      setError(null);
    }
    try {
      const q = new URLSearchParams({ limit: "40" });
      if (before !== null) q.set("before", String(before));
      const next = await get<Page>(`/api/sessions/${id}?${q}`);
      if (current.current !== id) return;
      if (mode === "merge") {
        setPage((old) => (old ? { ...next, cursor: old.cursor } : next)); // keep how far back the reader has paged
        setEntries((old) => mergeLatest(old, next.entries));
      } else {
        setPage(next);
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
    autoLoads.current = 0;
    void load(null, "replace");
  }, [load, id]);

  useEffect(() => {
    if (!live || selecting) return;
    const t = setInterval(() => document.visibilityState === "visible" && void load(null, "merge"), 4000);
    return () => clearInterval(t);
  }, [live, selecting, load]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    if (restore.current !== null) {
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
  const top = () => {
    box.current!.scrollTop = 0; // the oldest message loaded, where "Load earlier" is when there are older ones
  };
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
    if (live) void load(null, "merge"); // catch up on what came meanwhile
  };
  const latest = () => {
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
      <div className="content" ref={box} onScroll={onScroll} onLoadCapture={keepPinned}>
        {error && <div className="error" role="alert">Could not load transcript: {error}</div>}
        {page?.cursor != null && <button className="chip-btn" style={{ width: "100%", marginBottom: 8 }} disabled={busy} onClick={() => load(page.cursor, "older")}>Load earlier</button>}
        {groupEntries(entries).map((b) => (b.type === "tools" ? <ToolGroup key={b.entries[0]!.id} entries={b.entries} /> : <Bubble key={b.entry.id} e={b.entry} />))}
        {page && entries.length === 0 && <div className="notice">Nothing to show yet.</div>}
        {busy && entries.length === 0 && <div className="notice">Loading…</div>}
      </div>
      {!selecting && entries.length > 0 && (
        <div className="float-row">
          {down && <button className="latest" onClick={top}>Top</button>}
          <button className="latest" onClick={startSelecting}>Select</button>
        </div>
      )}
      {away && !selecting && <button className="latest primary" onClick={latest}>Latest</button>}
    </div>
  );
}

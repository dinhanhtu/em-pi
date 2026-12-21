import { useEffect, useRef, useState } from "react";
import { get } from "../api.ts";
import { useRecent } from "../hooks.ts";
import { highlightParts, searchedPercent } from "../logic.ts";
import type { Hit } from "../types.ts";
import { JumpTime } from "./JumpTime.tsx";
import { GhostInput } from "./GhostInput.tsx";
import { fromList } from "./ghostList.ts";

interface Answer {
  hits: Hit[];
  cursor: number | null;
  size: number;
}

const stamp = (ts: string) => (ts ? new Date(ts).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const KIND: Record<Hit["kind"], string> = { user: "You", assistant: "Agent", tool: "Tool call", result: "Tool result", marker: "" };

/**
 * Search for a word anywhere in the session, not just in what is loaded: the server reads the whole file from its end,
 * newest match first, in steps. Stays mounted while closed so the results are still there when it is opened again.
 */
export function TranscriptSearch({ id, open, onClose, onPick }: { id: string; open: boolean; onClose: () => void; onPick: (hit: Pick<Hit, "id" | "at">, query?: string) => void }) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState(""); // what the results are for
  const [hits, setHits] = useState<Hit[]>([]);
  const [cursor, setCursor] = useState<number | null>(null);
  const [size, setSize] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const run = useRef(0); // a newer search makes an older one stop
  const input = useRef<HTMLInputElement>(null);
  const [past, remember] = useRecent("search-recent:transcript");

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  /** Reads on from `before` until there are matches to show (a stretch with none is skipped over) or the start is reached. */
  const search = async (q: string, before: number | null, keep: Hit[]) => {
    const mine = ++run.current;
    setBusy(true);
    setError(null);
    let all = keep;
    let at = before;
    try {
      do {
        const params = new URLSearchParams({ q });
        if (at !== null) params.set("before", String(at));
        const a = await get<Answer>(`/api/sessions/${id}?${params}`);
        if (run.current !== mine) return;
        all = [...all, ...a.hits];
        at = a.cursor;
        setHits(all);
        setCursor(a.cursor);
        setSize(a.size);
      } while (at !== null && all.length === keep.length);
      if (all.length) remember(q);
    } catch (err) {
      if (run.current === mine) setError((err as Error).message);
    } finally {
      if (run.current === mine) setBusy(false);
    }
  };

  const submit = () => {
    const q = text.trim();
    if (q.length < 2) return setError("Type at least 2 characters.");
    setQuery(q);
    setHits([]);
    setSearched(true);
    void search(q, null, []);
  };

  const clear = () => {
    ++run.current;
    setText("");
    setQuery("");
    setHits([]);
    setCursor(null);
    setSize(0);
    setSearched(false);
    setError(null);
    setBusy(false);
    input.current?.focus();
  };

  const pct = searchedPercent(cursor, size);
  const canClear = text !== "" || busy || searched || hits.length > 0 || error !== null;
  return (
    <div className="search-panel" hidden={!open} role="dialog" aria-label="Search this session or jump to a time">
      <div className="find-bar">
        <GhostInput
          boxRef={input}
          type="search"
          value={text}
          placeholder="Search the whole session"
          aria-label="Search the whole session"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          onValue={setText}
          source={fromList(past)}
          onKeyDown={(e) => (e.key === "Enter" ? submit() : e.key === "Escape" && onClose())}
        />
        <button aria-label="Search" onClick={submit} disabled={busy}>Go</button>
        <button aria-label="Close search" onClick={onClose}>✕</button>
      </div>
      <JumpTime id={id} open={open} onPick={onPick} />
      <div className="search-results">
        {canClear && (
          <div className="toolbar chips">
            <button type="button" className="chip-btn" onClick={clear}>Clear</button>
            {searched && !error && <span className="sub">{hits.length} match{hits.length === 1 ? "" : "es"}</span>}
          </div>
        )}
        {error && <div className="error" role="alert">{error}</div>}
        {hits.map((h) => (
          <button className="card search-hit" data-track="Open a transcript hit" key={`${h.id}@${h.at}`} onClick={() => onPick(h, query)}>
            <span className="sub">{[KIND[h.kind], h.tool, stamp(h.ts)].filter(Boolean).join(" · ")}</span>
            <span className="snippet">{highlightParts(h.snippet, query).map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : p.text))}</span>
          </button>
        ))}
        {searched && !busy && !error && hits.length === 0 && <div className="notice">No message has “{query}”.</div>}
        {busy && <div className="notice" aria-live="polite">Searching{pct !== null && cursor !== null ? ` · ${pct}% of the session` : ""}…</div>}
        {!busy && cursor !== null && (
          <button className="chip-btn search-more" onClick={() => void search(query, cursor, hits)}>
            Search older{pct !== null ? ` (${pct}% searched)` : ""}
          </button>
        )}
        {!busy && searched && cursor === null && hits.length > 0 && <div className="notice">{hits.length} message{hits.length === 1 ? "" : "s"}, to the start of the session.</div>}
      </div>
    </div>
  );
}

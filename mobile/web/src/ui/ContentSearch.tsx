import { useRef, useState } from "react";
import { get } from "../api.ts";
import { useRecent } from "../hooks.ts";
import { agoLabel, highlightParts, searchedNote } from "../logic.ts";
import { sessionHash } from "../hash.ts";
import type { Found, SessionAgent } from "../types.ts";
import { GhostInput } from "./GhostInput.tsx";
import { fromList } from "./ghostList.ts";

type Scope = "all" | SessionAgent;
interface Last {
  text: string;
  scope: Scope;
  found: Found;
}

let last: Last | null = null; // kept while the app is open, so Back from a result returns to the same list

/** Searches the words of the latest sessions of every agent (or one), and opens a result at its message with the words marked. */
export function ContentSearch() {
  const [text, setText] = useState(last?.text ?? "");
  const [scope, setScope] = useState<Scope>(last?.scope ?? "all");
  const [found, setFound] = useState<Found | null>(last?.found ?? null);
  const [shownFor, setShownFor] = useState(last?.text ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useRef(0);
  const [past, remember] = useRecent("search-recent:sessions");

  const search = async (q: string, s: Scope) => {
    const mine = ++run.current;
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams({ q });
      if (s !== "all") params.set("agent", s);
      const a = await get<Found>(`/api/search?${params}`);
      if (run.current !== mine) return;
      last = { text: q, scope: s, found: a };
      setFound(a);
      setShownFor(q);
      if (a.results.length) remember(q);
    } catch (err) {
      if (run.current === mine) setError((err as Error).message);
    } finally {
      if (run.current === mine) setBusy(false);
    }
  };
  const query = text.trim();
  const submit = () => query.length >= 2 && void search(query, scope);
  const clear = () => {
    ++run.current;
    last = null;
    setText("");
    setScope("all");
    setFound(null);
    setShownFor("");
    setError(null);
    setBusy(false);
  };
  // Nothing to scope until there are words or results, and a scope picked earlier stays visible so it is never applied unseen.
  const scoping = text !== "" || found !== null || scope !== "all";

  return (
    <section className="content-search" aria-label="Search inside sessions">
      <form className="find-bar" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <GhostInput type="search" value={text} placeholder="Search what was said, in every session" aria-label="Words to find in sessions" enterKeyHint="search" onValue={setText} source={fromList(past)} />
        <button type="submit" className="chip-btn" aria-label="Search" disabled={busy || query.length < 2}>{busy ? "…" : "Go"}</button>
      </form>
      {scoping && (
        <div className="toolbar chips">
          {(["all", "omp", "agy", "claude"] as const).map((a) => (
            <button key={a} className="chip-btn" aria-pressed={scope === a} onClick={() => { setScope(a); if (query.length >= 2 && found) void search(query, a); }}>{a === "all" ? "Every agent" : a}</button>
          ))}
          <button type="button" className="chip-btn" onClick={clear}>Clear</button>
        </div>
      )}
      {error && <div className="error">Could not search: {error}</div>}
      {busy && <div className="notice">Searching the latest sessions…</div>}
      {found && !busy && <div className="notice">{searchedNote(found)}</div>}
      {found && found.results.map((s) => (
        <article className="card" key={s.id}>
          <div className="row">
            <div className="project grow">{s.project}</div>
            <span className="chip agent">{s.agent}</span>
          </div>
          <div className="sub">{s.title} · {agoLabel(s.updated)}</div>
          {s.hits.map((h) => (
            <a key={h.id} className="chip-btn search-hit" data-track="Open a search hit" href={sessionHash(s.id, h.at, h.id, shownFor)}>
              <span className="snippet">{highlightParts(h.snippet, shownFor).map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : p.text))}</span>
            </a>
          ))}
        </article>
      ))}
    </section>
  );
}

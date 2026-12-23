import { filterPins, pinProjects, pinWho, validChoice } from "../logic.ts";
import { useBarInsets } from "../useBarInsets.ts";
import { useState } from "react";
import { del } from "../api.ts";
import { usePoll, useScrollPlace } from "../hooks.ts";
import { useKept } from "../visitState.ts";
import { go, sessionHash } from "../router.ts";
import { backTabHash } from "../tabMemory.ts";
import type { Pin } from "../types.ts";
import { OfflineNote } from "../ui/OfflineNote.tsx";
import { BackIcon } from "../ui/icons.tsx";
import { SearchField } from "../ui/SearchField.tsx";

const stamp = (ts: string) => (ts ? new Date(ts).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const SEARCH_FROM = 4;

/** Every pinned message across sessions, most recently pinned first: tap one to open its session at that message. */
export function AllPins() {
  const app = useBarInsets();
  const place = useScrollPlace("pins");
  const list = usePoll<{ pins: Pin[] }>("/api/pins?all=1");
  // Opening a pin leaves this screen, so the search and project chip are kept for the visit: the walk through pins would otherwise start over each time.
  const [query, setQuery] = useKept("pins.query", "");
  const [project, setProject] = useKept("pins.project", "all");
  const [error, setError] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const pins = list.data?.pins ?? [];
  const projects = pinProjects(pins);
  const picked = validChoice(project, ["all", ...projects.map((p) => p.name)], "all");
  const shown = filterPins(pins, query, picked);
  const filtering = query.trim() !== "";
  const filtered = filtering || picked !== "all";
  const scopedTotal = picked === "all" ? pins.length : (projects.find((p) => p.name === picked)?.count ?? 0);

  const unpin = async (p: Pin) => {
    try {
      await del(`/api/pins?session=${encodeURIComponent(p.session)}&id=${encodeURIComponent(p.id)}`);
      list.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="app floating" ref={app}>
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to the tab you came from" onClick={() => go(backTabHash())}><BackIcon /></button>
        <h1>Pinned</h1>
      </header>
      {(pins.length >= SEARCH_FROM || query !== "") && (
        <div className="find-bar">
          <SearchField
            type="search"
            value={query}
            placeholder="Search pinned messages"
            aria-label="Search pinned messages"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            onValue={setQuery} count={shown.length} storeKey="search-recent:pins" names={() => [...projects.map((p) => p.name), ...pins.flatMap((p) => (p.title ? [p.title] : []))]}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
          />
          {filtering && <span className="find-count" aria-live="polite">{shown.length}/{scopedTotal}</span>}
        </div>
      )}
      <main className="content" ref={place}>
        <OfflineNote />
        {(error || list.error) && <div className="error" role="alert">{error ?? list.error}</div>}
        {(projects.length >= 2 || filtered) && (
          <div className="toolbar chips" role="group" aria-label="Filter pinned messages">
            {/* Shut it is one chip naming the project; a tap lists the choices, and picking one shuts it. */}
            {filtersOpen ? (
              <>
                {projects.length >= 2 && (
                  <>
                    <button className="chip-btn" data-track="All pins filter" aria-pressed={picked === "all"} onClick={() => { setProject("all"); setFiltersOpen(false); }}>All · {pins.length}</button>
                    {projects.map((p) => (
                      <button key={p.name} data-track="Pinned project chip" className="chip-btn" aria-pressed={picked === p.name} onClick={() => { setProject(p.name); setFiltersOpen(false); }}>{p.name} · {p.count}</button>
                    ))}
                  </>
                )}
                {filtered && <button type="button" className="chip-btn" onClick={() => { setProject("all"); setQuery(""); setFiltersOpen(false); }}>Clear filters</button>}
                <button type="button" className="chip-btn" aria-label="Hide the filters" onClick={() => setFiltersOpen(false)}>{"\u00d7"}</button>
              </>
            ) : (
              <button type="button" className="chip-btn" aria-pressed={filtered} aria-expanded={false} aria-label={`Filter pinned messages: ${picked === "all" ? "All" : picked}`} onClick={() => setFiltersOpen(true)}>{picked === "all" ? `All \u00b7 ${pins.length}` : `${picked} \u00b7 ${scopedTotal}`} {"\u25be"}</button>
            )}
          </div>
        )}
        {list.data && pins.length === 0 && <div className="notice">Nothing pinned yet. Tap Pin under a message in a transcript.</div>}
        {pins.length > 0 && shown.length === 0 && <div className="notice">No pinned message matches.</div>}
        {shown.map((p) => (
          <div className="pin-row" key={`${p.session}/${p.id}`}>
            <button className="card search-hit" data-track="Open a pin" onClick={() => go(sessionHash(p.session, p.at, p.id))}>
              <span className="sub">{[p.project ?? p.session.slice(0, 8), p.title, pinWho(p.kind), stamp(p.ts)].filter(Boolean).join(" · ")}</span>
              <span className="snippet">{p.snippet || "(no text)"}</span>
            </button>
            <button className="pin-remove" aria-label="Unpin this message" onClick={() => void unpin(p)}>Unpin</button>
          </div>
        ))}
      </main>
    </div>
  );
}

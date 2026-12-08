import { filterPins, pinWho } from "../logic.ts";
import { useState } from "react";
import { del } from "../api.ts";
import { usePoll } from "../hooks.ts";
import { go, sessionHash } from "../router.ts";
import type { Pin } from "../types.ts";
import { OfflineNote } from "../ui/OfflineNote.tsx";
import { BackIcon } from "../ui/icons.tsx";

const stamp = (ts: string) => (ts ? new Date(ts).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const SEARCH_FROM = 4;

/** Every pinned message across sessions, most recently pinned first: tap one to open its session at that message. */
export function AllPins() {
  const list = usePoll<{ pins: Pin[] }>("/api/pins?all=1");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const pins = list.data?.pins ?? [];
  const shown = filterPins(pins, query);
  const filtering = query.trim() !== "";

  const unpin = async (p: Pin) => {
    try {
      await del(`/api/pins?session=${encodeURIComponent(p.session)}&id=${encodeURIComponent(p.id)}`);
      list.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="app">
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to panes" onClick={() => go("#/panes")}><BackIcon /></button>
        <h1>Pinned</h1>
      </header>
      {(pins.length >= SEARCH_FROM || query !== "") && (
        <div className="find-bar">
          <input
            type="search"
            value={query}
            placeholder="Search pinned messages"
            aria-label="Search pinned messages"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            onChange={(e) => setQuery(e.target.value)}
          />
          {filtering && <span className="find-count" aria-live="polite">{shown.length}/{pins.length}</span>}
        </div>
      )}
      <main className="content">
        <OfflineNote />
        {(error || list.error) && <div className="error" role="alert">{error ?? list.error}</div>}
        {list.data && pins.length === 0 && <div className="notice">Nothing pinned yet. Tap Pin under a message in a transcript.</div>}
        {pins.length > 0 && shown.length === 0 && <div className="notice">No pinned message matches.</div>}
        {shown.map((p) => (
          <div className="pin-row" key={`${p.session}/${p.id}`}>
            <button className="card search-hit" onClick={() => go(sessionHash(p.session, p.at, p.id))}>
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

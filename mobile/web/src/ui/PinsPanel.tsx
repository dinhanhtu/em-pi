import { useState } from "react";
import { filterPins, pinWho } from "../logic.ts";
import type { Pin } from "../types.ts";
import { SearchField } from "./SearchField.tsx";

const stamp = (ts: string) => (ts ? new Date(ts).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const SEARCH_FROM = 4;

/** The messages pinned in this session, in conversation order: tap one to open the session at it. */
export function PinsPanel({ pins, open, onClose, onPick, onUnpin }: { pins: Pin[]; open: boolean; onClose: () => void; onPick: (pin: Pin) => void; onUnpin: (pin: Pin) => void }) {
  const [query, setQuery] = useState("");
  const shown = filterPins(pins, query);
  const filtering = query.trim() !== "";
  return (
    <div className="search-panel" hidden={!open} role="dialog" aria-label="Pinned messages">
      <div className="find-bar">
        <h2 className="pins-title">Pinned messages</h2>
        <button aria-label="Close pinned messages" onClick={onClose}>✕</button>
      </div>
      {(pins.length >= SEARCH_FROM || query !== "") && (
        <div className="find-bar">
          <SearchField
            type="search"
            value={query}
            placeholder="Search pinned messages"
            aria-label="Search pinned messages in this session"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            onValue={setQuery} count={shown.length} storeKey="search-recent:pins-session"
            onKeyDown={(e) => e.key === "Escape" && (query ? setQuery("") : onClose())}
          />
          {filtering && <span className="find-count" aria-live="polite">{shown.length}/{pins.length}</span>}
        </div>
      )}
      <div className="search-results">
        {pins.length === 0 && <div className="notice">Nothing pinned in this session. Tap <b>Pin</b> under a message to keep it here.</div>}
        {pins.length > 0 && shown.length === 0 && <div className="notice">No pinned message matches.</div>}
        {shown.map((p) => (
          <div className="pin-row" key={p.id}>
            <button className="card search-hit" data-track="Open a pin" onClick={() => onPick(p)}>
              <span className="sub">{[pinWho(p.kind), stamp(p.ts)].filter(Boolean).join(" · ")}</span>
              <span className="snippet">{p.snippet || "(no text)"}</span>
            </button>
            <button className="pin-remove" aria-label="Unpin this message" onClick={() => onUnpin(p)}>Unpin</button>
          </div>
        ))}
      </div>
    </div>
  );
}

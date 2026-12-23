import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { compact, money, splitLabel, tokenSplit, totalsLabel } from "../logic.ts";
import type { SessionRow } from "../types.ts";
import { ChevronIcon, PinIcon, SearchIcon, SelectIcon, TopIcon } from "./icons.tsx";
import { useBarSlots } from "./barSlots.tsx";
import { SubAgents } from "./SubAgents.tsx";

interface Totals {
  cost: number | null;
  tokens: number;
  input?: number;
  output?: number;
  own?: number;
  subagents?: number;
}

/**
 * What the session cost (tap for the split, its sub-agents and the three things you do while reading it). On the pane page
 * the chip sits in the top bar's own row, so the page spends no line on it; elsewhere it is one slim row above the messages
 * with the three actions beside it.
 */
export function TranscriptBar({ totals, children, canTop, busy, pins = 0, onSearch, onSelect, onTop, onPins }: {
  totals?: Totals;
  children?: SessionRow[];
  canTop: boolean;
  busy: boolean;
  /** How many messages are pinned; the list is one tap away here instead of at the very top of a long conversation, and with none it says how to pin. */
  pins?: number;
  onSearch: () => void;
  onSelect: () => void;
  onTop: () => void;
  onPins?: () => void;
}) {
  const [open, setOpen] = useState(false);
  // The figures were opened to be looked at, then closed again with a second tap on the chip (30 of 76 taps after "Session totals" were
  // that): any touch outside the details, whether it scrolls the transcript or presses something, closes them and is still its own action.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (e.target instanceof Element && !e.target.closest(".bar-detail, .bar-summary")) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const split = totals ? splitLabel(totals) : "";
  const subs = children?.length ?? 0;
  const label = totals && totals.tokens > 0 ? totalsLabel(totals) : "Session";
  const io = totals ? tokenSplit(totals) : "";
  const slots = useBarSlots();
  const docked = slots?.bar ?? null;
  const more = docked !== null || !!io || !!split || subs > 0;
  // Docked in the top bar there is room for a figure, not a sentence; the sentence is the first line of the details.
  const short = totals && totals.tokens > 0 ? (totals.cost ? money(totals.cost) : `${compact(totals.tokens)} tok`) : "Session";
  const act = (run: () => void) => () => {
    setOpen(false);
    run();
  };
  // Docked in the top bar the chip is the only way to these tools, and "Session totals" was 28 taps a day with nothing logged after it: the labels say what the tap was for.
  const head = (
    <>
        {more ? (
          <button className="bar-summary" data-track="Session totals" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span className="bar-text">
              <span className="bar-total">{docked ? short : label}</span>
            </span>
            <ChevronIcon up={open} />
          </button>
        ) : (
          <span className="bar-summary static"><span className="bar-text"><span className="bar-total">{label}</span></span></span>
        )}
    </>
  );
  return (
    <div className="transcript-bar">
      {docked ? createPortal(head, docked) : (
        <div className="bar-row">
          {head}
          {canTop && <button className="icon-btn" aria-label="Go to the first message" disabled={busy} onClick={onTop}><TopIcon /></button>}
          {onPins && <button className="icon-btn" aria-label={`Pinned messages (${pins})`} onClick={onPins}><PinIcon /></button>}
          <button className="icon-btn" aria-label="Search this session" onClick={onSearch}><SearchIcon /></button>
          <button className="icon-btn" aria-label="Select text to copy" onClick={onSelect}><SelectIcon /></button>
        </div>
      )}
      {open && more && (
        <div className="bar-detail">
          {docked && (
            <div className="bar-actions" role="group" aria-label="Reading tools">
              {canTop && <button data-track="Reading tool: First message" disabled={busy} onClick={act(onTop)}>First message</button>}
              {onPins && <button data-track="Reading tool: Pinned" onClick={act(onPins)}>{pins > 0 ? `Pinned ${pins}` : "Pinned"}</button>}
              <button data-track="Reading tool: Search" onClick={act(onSearch)}>Search</button>
              <button data-track="Reading tool: Select text" onClick={act(onSelect)}>Select text</button>
            </div>
          )}
          {docked && <div className="sub">{label}</div>}
          {io && <div className="sub">{io}</div>}
          {split && <div className="sub">{split}</div>}
          {!!children?.length && <SubAgents rows={children} open />}
        </div>
      )}
    </div>
  );
}

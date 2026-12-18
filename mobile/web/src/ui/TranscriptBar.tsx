import { useState } from "react";
import { splitLabel, tokenSplit, totalsLabel } from "../logic.ts";
import type { SessionRow } from "../types.ts";
import { ChevronIcon, SearchIcon, SelectIcon, TopIcon } from "./icons.tsx";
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
 * One slim row above the messages: what the session cost (tap for the split and its sub-agents) and the three things
 * you do while reading it. They used to float over the text, and the totals, split and sub-agents stacked three lines in it.
 */
export function TranscriptBar({ totals, children, canTop, busy, onSearch, onSelect, onTop }: {
  totals?: Totals;
  children?: SessionRow[];
  canTop: boolean;
  busy: boolean;
  onSearch: () => void;
  onSelect: () => void;
  onTop: () => void;
}) {
  const [open, setOpen] = useState(false);
  const split = totals ? splitLabel(totals) : "";
  const subs = children?.length ?? 0;
  const label = totals && totals.tokens > 0 ? totalsLabel(totals) : "Session";
  const io = totals ? tokenSplit(totals) : "";
  const more = !!io || !!split || subs > 0;
  const slots = useBarSlots();
  return (
    <div className="transcript-bar">
      <div className="bar-row">
        <span className="bar-lead" ref={slots?.setLead} />
        {more ? (
          <button className="bar-summary" data-track="Session totals" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span className="bar-text">
              <span className="bar-total">{label}</span>
            </span>
            <ChevronIcon up={open} />
          </button>
        ) : (
          <span className="bar-summary static"><span className="bar-text"><span className="bar-total">{label}</span></span></span>
        )}
        {canTop && <button className="icon-btn" aria-label="Go to the first message" disabled={busy} onClick={onTop}><TopIcon /></button>}
        <button className="icon-btn" aria-label="Search this session" onClick={onSearch}><SearchIcon /></button>
        <button className="icon-btn" aria-label="Select text to copy" onClick={onSelect}><SelectIcon /></button>
      </div>
      <div className="bar-steward" ref={slots?.setBody} />
      {open && more && (
        <div className="bar-detail">
          {io && <div className="sub">{io}</div>}
          {split && <div className="sub">{split}</div>}
          {!!children?.length && <SubAgents rows={children} open />}
        </div>
      )}
    </div>
  );
}

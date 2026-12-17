import { useEffect, useRef, type InputHTMLAttributes, type KeyboardEvent } from "react";
import { useRecent } from "../hooks.ts";
import { GhostLayer } from "./Ghost.tsx";
import { fromLists } from "./ghostList.ts";
import { useGhost } from "./useGhost.ts";
import "./ghostField.css";
import "./searchGhost.css";

const IDLE_MS = 1200;
const MIN_CHARS = 2;

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "onKeyDown"> {
  value: string;
  onValue: (text: string) => void;
  /** How many items the query matches now: a query is only worth remembering once it found something. */
  count: number;
  /** Names already loaded in the view, read when a suggestion is asked for (no request, no copy per render). */
  names: () => readonly string[];
  /** localStorage list of this field's past queries. */
  storeKey: string;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
}

/**
 * A filter-as-you-type search box that also completes the query: first from past queries that found something, then from `names`.
 * The filtering itself stays the caller's: it just receives the same text it always did.
 */
export function SearchField({ value, onValue, count, names, storeKey, onKeyDown, ...rest }: Props) {
  const box = useRef<HTMLInputElement>(null);
  const [recent, remember] = useRecent(storeKey);
  const ghost = useGhost(value, true, box, (line, signal) => fromLists([recent, names()])(line, signal), onValue);
  const query = value.trim();

  // Left alone for a moment with results showing, or sent with Enter, the query joins the past ones.
  useEffect(() => {
    if (query.length < MIN_CHARS || count === 0) return;
    const timer = setTimeout(() => remember(query), IDLE_MS);
    return () => clearTimeout(timer);
  }, [query, count, remember]);

  const keys = (e: KeyboardEvent<HTMLInputElement>) => {
    ghost.onKeyDown(e);
    if (e.defaultPrevented) return; // Escape or Tab went to the suggestion
    if (e.key === "Enter" && query.length >= MIN_CHARS && count > 0) remember(query);
    onKeyDown?.(e);
  };

  return (
    <div className="ghost-field search-ghost" data-ghost={ghost.rest && !ghost.clipped ? "" : undefined}>
      <input {...rest} ref={box} type="search" value={value} onChange={(e) => onValue(e.target.value)} onSelect={ghost.sync} onKeyDown={keys} />
      <GhostLayer line={value} ghost={ghost} />
    </div>
  );
}

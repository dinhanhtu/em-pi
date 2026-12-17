import { useEffect, type InputHTMLAttributes, type KeyboardEvent, type RefObject } from "react";
import { useRecent } from "../hooks.ts";
import { GhostInput } from "./GhostInput.tsx";
import { fromLists } from "./ghostList.ts";

const IDLE_MS = 1200;
const MIN_CHARS = 2;

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "onKeyDown"> {
  value: string;
  onValue: (text: string) => void;
  /** How many items the query matches now: a query is only worth remembering once it found something. */
  count: number;
  /** Names already loaded in the view, read when a suggestion is asked for (no request, no copy per render). */
  names?: () => readonly string[];
  /** localStorage list of this field's past queries. */
  storeKey: string;
  boxRef?: RefObject<HTMLInputElement | null>;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
}

/**
 * A filter-as-you-type search box that also completes the query: first from past queries that found something, then from `names`.
 * The filtering itself stays the caller's: it just receives the same text it always did.
 */
export function SearchField({ value, onValue, count, names, storeKey, onKeyDown, type = "search", ...rest }: Props) {
  const [recent, remember] = useRecent(storeKey);
  const query = value.trim();

  // Left alone for a moment with results showing, or sent with Enter, the query joins the past ones.
  useEffect(() => {
    if (query.length < MIN_CHARS || count === 0) return;
    const timer = setTimeout(() => remember(query), IDLE_MS);
    return () => clearTimeout(timer);
  }, [query, count, remember]);

  const keys = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && query.length >= MIN_CHARS && count > 0) remember(query);
    onKeyDown?.(e);
  };
  return <GhostInput {...rest} type={type} value={value} onValue={onValue} onKeyDown={keys} source={(line, signal) => fromLists([recent, names?.() ?? []])(line, signal)} />;
}

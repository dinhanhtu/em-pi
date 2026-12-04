import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { findRanges, paint, reveal } from "../highlight.ts";
import type { Entry } from "../types.ts";

/**
 * The word a search result was opened for, marked in every loaded message. Every loaded message is searched again
 * whenever more are loaded. Until the reader steps, the current match is the first one in the opened message.
 */
export function useMatches(box: RefObject<HTMLElement | null>, entries: Entry[], query: string | null) {
  const [matches, setMatches] = useState<Range[]>([]);
  const [at, setAt] = useState(0);
  const stepped = useRef(false); // the reader moved to another match, so a reload keeps their place

  useLayoutEffect(() => {
    const root = box.current;
    const found = root && query ? findRanges(root, query) : [];
    setMatches(found);
    setAt((i) => {
      if (stepped.current) return Math.min(Math.max(i, 0), Math.max(found.length - 1, 0));
      const opened = root?.querySelector(".hit");
      const first = opened ? found.findIndex((r) => opened.contains(r.startContainer)) : -1;
      return Math.max(first, 0);
    });
  }, [entries, query]);

  useEffect(() => {
    paint(matches, at);
    return () => paint([], 0);
  }, [matches, at]);

  return {
    matches,
    at,
    /** A new search result: the first match in it is current again. */
    reset: () => {
      stepped.current = false;
    },
    step: (by: -1 | 1) => {
      stepped.current = true;
      const next = (at + by + matches.length) % matches.length;
      setAt(next);
      if (matches[next]) reveal(matches[next]!);
    },
  };
}

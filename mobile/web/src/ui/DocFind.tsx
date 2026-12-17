import { useEffect, useLayoutEffect, useState, type RefObject } from "react";
import { findRanges, paint, reveal } from "../highlight.ts";
import { stepMatch } from "../match.ts";
import { ChevronIcon } from "./icons.tsx";

/** Find a word in the file being read: every match is marked, the arrows (or Enter / Shift+Enter) step through them. */
export function DocFind({ body, text }: { body: RefObject<HTMLElement | null>; text: string }) {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Range[]>([]);
  const [at, setAt] = useState(0);

  // `body` holds only the rendered file, so the counter below is never searched itself.
  useLayoutEffect(() => {
    const root = body.current;
    setMatches(root && query.trim() ? findRanges(root, query) : []);
    setAt(0);
  }, [query, text]);

  useEffect(() => {
    paint(matches, at);
    const now = matches[at];
    if (now) reveal(now);
    return () => paint([], 0);
  }, [matches, at]);

  const step = (by: -1 | 1) => setAt((i) => stepMatch(i, by, matches.length));
  return (
    <div className="find-bar doc-find" role="search">
      <input
        type="search"
        value={query}
        placeholder="Find in this file"
        aria-label="Find in this file"
        enterKeyHint="next"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") step(e.shiftKey ? -1 : 1);
          if (e.key === "Escape") setQuery("");
        }}
      />
      {query.trim() !== "" && <span className="find-count" aria-live="polite">{matches.length ? `${at + 1}/${matches.length}` : "none"}</span>}
      <button aria-label="Previous match" data-track="Previous match in the file" disabled={matches.length < 2} onClick={() => step(-1)}><ChevronIcon up /></button>
      <button aria-label="Next match" data-track="Next match in the file" disabled={matches.length < 2} onClick={() => step(1)}><ChevronIcon /></button>
    </div>
  );
}

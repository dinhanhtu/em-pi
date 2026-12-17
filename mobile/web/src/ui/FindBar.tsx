import { useEffect, useRef } from "react";
import { SearchField } from "./SearchField.tsx";

interface Props {
  query: string;
  onQuery: (q: string) => void;
  count: number;
  index: number; // 0-based, which match is showing
  onStep: (by: 1 | -1) => void;
  onClose: () => void;
}

/** Search the screen: type to find, the arrows (or Enter / Shift+Enter) step through the matches. */
export function FindBar({ query, onQuery, count, index, onStep, onClose }: Props) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  return (
    <div className="find-bar find-bar-steps" role="search">
      <SearchField
        boxRef={input}
        type="search"
        value={query}
        placeholder="Find in screen"
        aria-label="Find in the terminal screen"
        enterKeyHint="next"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        onValue={onQuery}
        count={count}
        storeKey="search-recent:screen-find"
        onKeyDown={(e) => {
          if (e.key === "Enter") onStep(e.shiftKey ? -1 : 1);
          if (e.key === "Escape") onClose();
        }}
      />
      <span className="find-count" aria-live="polite">{query ? `${count ? index + 1 : 0}/${count}` : ""}</span>
      <button aria-label="Previous match" disabled={count === 0} onClick={() => onStep(-1)}>{"\u25b2"}</button>
      <button aria-label="Next match" disabled={count === 0} onClick={() => onStep(1)}>{"\u25bc"}</button>
      <button aria-label="Close search" onClick={onClose}>{"\u00d7"}</button>
    </div>
  );
}

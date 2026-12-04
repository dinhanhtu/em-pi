import { ChevronIcon } from "./icons.tsx";

/** Where the reader is among the words a search found in what is loaded: previous, next, and clear. */
export function MatchBar({ query, index, count, onStep, onClear }: { query: string; index: number; count: number; onStep: (by: -1 | 1) => void; onClear: () => void }) {
  return (
    <div className="match-bar" role="group" aria-label="Matches of the search">
      <span className="match-label" aria-live="polite">“{query}” · {count === 0 ? "none loaded" : `${index + 1} of ${count}`}</span>
      <button aria-label="Previous match" disabled={count < 2} onClick={() => onStep(-1)}><ChevronIcon up /></button>
      <button aria-label="Next match" disabled={count < 2} onClick={() => onStep(1)}><ChevronIcon /></button>
      <button aria-label="Clear highlights" onClick={onClear}>✕</button>
    </div>
  );
}

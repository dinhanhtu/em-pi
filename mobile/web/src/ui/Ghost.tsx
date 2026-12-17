import type { Ghost } from "./useGhost.ts";
import "./ghost.css";

/** The ghost text and its Accept chip for useGhost: place it right after the field, inside the field's positioned parent. */
export function GhostLayer({ line, ghost }: { line: string; ghost: Ghost }) {
  return (
    <>
      <div className="ghost-layer" ref={ghost.overlay} aria-hidden="true">
        <span>{line}</span>
        <em style={ghost.clipped ? { visibility: "hidden" } : undefined}>{ghost.rest}</em>
      </div>
      {ghost.rest && !ghost.clipped && (
        <button type="button" className="ghost-accept" aria-label="Accept the suggestion" onMouseDown={(e) => e.preventDefault()} onClick={ghost.take}>Accept</button>
      )}
    </>
  );
}

import type { ReactNode } from "react";
import { ClearIcon } from "./icons.tsx";

/** Wraps one text field: once it holds text, a clear button sits inside its right edge. It does not take focus from the field, so the keyboard stays up on a phone. */
export function ClearField({ value, onClear, label = "Clear the message", inlineGhost, children }: { value: string; onClear: () => void; label?: string; inlineGhost?: boolean; children: ReactNode }) {
  const filled = value.length > 0;
  return (
    // inlineGhost: set (true when a suggestion shows) the chip sits inside the field, left of the clear button, as in a search box.
    <div className={`clearable${filled ? " filled" : ""}${inlineGhost === undefined ? "" : " ghost-inline"}`} data-search={inlineGhost === undefined ? undefined : ""} data-ghost={inlineGhost ? "" : undefined}>
      {children}
      {filled && (
        <button type="button" className="clear-btn" aria-label={label} title={label} data-track="Clear message" onMouseDown={(e) => e.preventDefault()} onClick={onClear}>
          <ClearIcon />
        </button>
      )}
    </div>
  );
}

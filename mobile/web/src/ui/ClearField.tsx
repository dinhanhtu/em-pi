import type { ReactNode } from "react";
import { ClearIcon } from "./icons.tsx";

/** Wraps one text field: once it holds text, a clear button sits inside its right edge. It does not take focus from the field, so the keyboard stays up on a phone. */
export function ClearField({ value, onClear, label = "Clear the message", children }: { value: string; onClear: () => void; label?: string; children: ReactNode }) {
  const filled = value.length > 0;
  return (
    <div className={`clearable${filled ? " filled" : ""}`}>
      {children}
      {filled && (
        <button type="button" className="clear-btn" aria-label={label} title={label} data-track="Clear message" onMouseDown={(e) => e.preventDefault()} onClick={onClear}>
          <ClearIcon />
        </button>
      )}
    </div>
  );
}

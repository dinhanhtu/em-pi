import { useRef } from "react";
import { padSteps } from "../keys.ts";

/** Drag on this key to move the cursor: one arrow key per step of travel, in the direction dragged (Termius's joystick).
 * It sits in the scrolling key row, so touch-action stays off or the row would scroll instead of the cursor moving. */
export function ArrowPad({ onKey }: { onKey: (key: string) => void }) {
  const from = useRef<{ x: number; y: number } | null>(null);
  return (
    <button
      className="arrow-pad"
      aria-label="Drag to move the cursor"
      title="Drag to move the cursor"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        if (!from.current) return;
        const { keys, rx, ry } = padSteps(e.clientX - from.current.x, e.clientY - from.current.y);
        if (keys.length === 0) return;
        from.current = { x: e.clientX - rx, y: e.clientY - ry };
        keys.forEach(onKey);
      }}
      onPointerUp={() => (from.current = null)}
      onPointerCancel={() => (from.current = null)}
    >
      {"\u271b"}
    </button>
  );
}

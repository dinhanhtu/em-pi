import { useRef } from "react";
import { go } from "../router.ts";
import { BellIcon } from "./icons.tsx";

const HOLD_MS = 500;

/** Recent alerts, with the held-alert count. A long press opens Snooze; the Alerts screen has the same control for a keyboard or a mouse. */
export function AlertsButton({ held, snoozed, onSnooze }: { held: number; snoozed: boolean; onSnooze: () => void }) {
  const timer = useRef<number>(undefined);
  const long = useRef(false);
  const stop = () => window.clearTimeout(timer.current);
  const label = `Recent alerts${snoozed ? ", snoozed" : ""}${held ? `, ${held} held alert${held === 1 ? "" : "s"} not seen` : ""}. Press and hold to snooze`;
  return (
    <button
      className="icon-btn"
      data-track="Alerts"
      data-snoozed={snoozed}
      aria-label={label}
      title="Recent alerts (hold to snooze)"
      onPointerDown={() => {
        long.current = false;
        timer.current = window.setTimeout(() => {
          long.current = true;
          onSnooze();
        }, HOLD_MS);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => !long.current && go("#/alerts")}
    >
      <BellIcon on />
      {held > 0 && <span className="count" aria-hidden="true">{held}</span>}
    </button>
  );
}

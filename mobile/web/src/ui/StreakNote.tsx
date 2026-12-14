import { streakNote } from "../failStreak.ts";
import type { RoutineRun } from "../types.ts";

/** The failure streak with the way out beside it: the card's own Pause sits under the plan, steps and history, a long scroll from the note that asks for it. */
export function StreakNote({ run, held, busy, onPause }: { run: RoutineRun; held: boolean; busy: boolean; onPause: () => void }) {
  const text = streakNote(run, held);
  if (!text) return null;
  return (
    <div className="live-note idle" role="status">
      {text}
      <div className="actions">
        <button data-track="Pause from the failure note" disabled={busy} onClick={onPause} style={{ minHeight: 44 }}>Pause 1 week</button>
      </div>
    </div>
  );
}

// Holding a routine from the text client, as the phone's routine card does: "Pause 1 day" and "Pause 1 week" under More, Resume
// while it is on hold, and the failure-streak note that offers the week. `p` and `P` on a routine row in the Inbox ask first.
// The server's pause and resume routes do the holding; the wording and the streak rule are the phone's own.

import { streakNote } from "../web/src/failStreak.ts";
import { holdLine } from "../web/src/routineLogic.ts";
import type { KnownRoutine, RoutineRun } from "../web/src/types.ts";
import type { Api } from "./api.ts";
import { wrap } from "./term.ts";
import { t } from "./theme.ts";

export type Hold = "1d" | "7d";

const span: Record<Hold, string> = { "1d": "1 day", "7d": "1 week" };

/** What `p` (a day) or `P` (a week) does to this row's routine: resume it when it is on hold, else pause it. */
export function holdAsk(run: RoutineRun, known: KnownRoutine[], hold: Hold): { text: string; action: "pause" | "resume" } {
  if (known.find((k) => k.name === run.routine)?.paused) return { text: `Resume routine "${run.routine}"? Its schedule runs again. (y/n)`, action: "resume" };
  return { text: `Pause routine "${run.routine}" for ${span[hold]}? It starts no new scheduled run until then. (y/n)`, action: "pause" };
}

export async function holdRoutine(api: Api, routine: string, action: "pause" | "resume", hold: Hold): Promise<void> {
  await api.post(`/api/routines/${encodeURIComponent(routine)}/${action}`, action === "pause" ? { hold } : {});
}

export const holdDone = (routine: string, action: "pause" | "resume", hold: Hold): string => (action === "pause" ? `Paused ${routine} for ${span[hold]}.` : `Resumed ${routine}.`);

/** Under the selected routine row: that it is on hold, or the streak note when its last runs all failed and `P` would stop the loop. */
export function holdLines(run: RoutineRun | undefined, known: KnownRoutine[], w: number): string[] {
  if (!run) return [];
  const paused = known.find((k) => k.name === run.routine)?.paused ?? null;
  const note = paused ? `${run.routine} is ${holdLine(paused)}. P resumes it.` : streakNote(run, false);
  if (!note) return [];
  const text = paused ? note : `${note} P pauses it for a week, p for a day.`;
  return wrap(text, Math.max(20, w - 2)).map((l) => (paused ? t.muted : t.yellow)(`  ${l}`));
}

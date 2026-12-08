// The phone's Routines chip in Sessions, for the text client: `o` narrows the list to one routine's sessions, then the next routine's,
// then back to all. A routine's sessions carry `[routine-name]` at the start of their title (routine-session-names.ts), so the
// existing `/` filter does the narrowing; nothing else has to know.

import type { SessionRow } from "../web/src/types.ts";

/** The routines that started a session in the list, newest session first. */
export const routineNames = (rows: SessionRow[]): string[] => [...new Set(rows.flatMap((r) => (r.routine ? [r.routine] : [])))];

/** The filter after `o`: the first routine, each next one, then "" for all. Unchanged when no routine has started a session. */
export function nextRoutineFilter(rows: SessionRow[], current: string): string {
  const names = routineNames(rows);
  if (names.length === 0) return current;
  const at = names.findIndex((n) => `[${n}]` === current);
  return at + 1 < names.length && at !== -1 ? `[${names[at + 1]}]` : at === -1 ? `[${names[0]}]` : "";
}

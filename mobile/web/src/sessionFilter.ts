/** Browser storage keys shared between Stats's routine spend table and Sessions's filter chips. */
export const SESSION_FILTER_KEYS = {
  agent: "sessions-agent",
  onlyOpen: "sessions-only-open",
  onlyRoutine: "sessions-only-routine",
  routine: "sessions-routine",
} as const;

/** Resolves a stored routine filter against loaded routine names so stale names never hide every session. */
export function validRoutinePick(stored: string, names: readonly string[]): string | null {
  return stored && names.includes(stored) ? stored : null;
}

/** Persists a routine filter so navigating from Stats opens Sessions narrowed to that routine. */
export function saveRoutineFilter(routine: string): void {
  try {
    localStorage.setItem(SESSION_FILTER_KEYS.agent, "all");
    localStorage.setItem(SESSION_FILTER_KEYS.onlyRoutine, "1");
    localStorage.setItem(SESSION_FILTER_KEYS.routine, routine);
    localStorage.setItem(SESSION_FILTER_KEYS.onlyOpen, "0");
  } catch {}
}

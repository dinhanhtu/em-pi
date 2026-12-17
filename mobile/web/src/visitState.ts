// The Panes list's chips and search box lived in the list itself, and opening a pane unmounts the list: coming back
// showed every pane again, so the walk the usage log records (filter to one project, open a pane, go back, open the
// next) paid the filter's tap on every step. They are held here for this visit only: a reload starts unfiltered, because
// a filter nobody remembers setting would look like panes gone missing.

import { useCallback, useState } from "react";

const kept = new Map<string, unknown>();

/** What was last kept under `key` in this visit, or `initial` when nothing was. */
export function keptValue<T>(key: string, initial: T): T {
  return kept.has(key) ? (kept.get(key) as T) : initial;
}

/** Keep `value` under `key` for the rest of this visit. */
export function keep<T>(key: string, value: T): void {
  kept.set(key, value);
}

/** Forget everything kept; for tests. */
export function forgetKept(): void {
  kept.clear();
}

/** useState whose value survives the view being unmounted and shown again. */
export function useKept<T>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => keptValue(key, initial));
  const set = useCallback(
    (v: T) => {
      keep(key, v);
      setValue(v);
    },
    [key],
  );
  return [value, set];
}

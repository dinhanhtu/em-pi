// Keeping your place in a list. Opening a pane, a session or an alert unmounts the list it came from, and coming
// back started it at the top: the usage log's walk (open a pane, read it, go back, take the next one) paid that on
// every step. The place each list was left at is held for this visit to the app, so going back lands where you
// were and a fresh start of the app begins at the top again.

/** Where each list was last left, for this visit only. */
const places = new Map<string, number>();

/** Remember that the list named `key` is showing from `top` pixels of its content. An unusable number (no
 * signal, a bounce above the top) is the top of the list, which is the same as asking for nothing. */
export function rememberPlace(key: string, top: number): void {
  places.set(key, Number.isFinite(top) && top > 0 ? Math.floor(top) : 0);
}

/** Where the list was left; a list nobody scrolled asks for nothing. */
export function placeOf(key: string): number {
  return places.get(key) ?? 0;
}

/** Where coming back lands: the place left, never past the bottom of what the list shows now — a pane closed
 * while you read it, so the list is shorter than the place you left. */
export function landing(top: number, scrollHeight: number, clientHeight: number): number {
  const room = Math.max(0, Math.floor(scrollHeight) - Math.floor(clientHeight));
  return Math.max(0, Math.min(Math.floor(top), room));
}

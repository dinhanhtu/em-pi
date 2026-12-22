import { useSyncExternalStore } from "react";

// A card's one-tap send of the agent's suggested message was the most used button (786 taps a week) and a wrong tap could not
// be taken back. The send now waits a few seconds, here and not in the card: the walk from project to project unmounts the card
// the moment the next one is picked, and the send must still go out (or be undone) from the strip.

export const UNDO_MS = 4000;

export interface PendingSend {
  id: number;
  paneId: string;
  name: string;
  text: string;
  state: "waiting" | "failed";
  error?: string;
}

type Fire = () => Promise<unknown>;

let items: PendingSend[] = [];
let nextId = 1;
const timers = new Map<number, ReturnType<typeof setTimeout>>();
const fires = new Map<number, Fire>();
const listeners = new Set<() => void>();

const set = (next: PendingSend[]): void => {
  items = next;
  listeners.forEach((l) => l());
};

/** Holds `fire` for `delay` ms; a second tap on the same pane while one waits is ignored. */
export function queueSend(paneId: string, name: string, text: string, fire: Fire, delay = UNDO_MS): void {
  if (items.some((i) => i.paneId === paneId && i.state === "waiting")) return;
  const id = nextId++;
  set([...items, { id, paneId, name, text, state: "waiting" }]);
  fires.set(id, fire);
  timers.set(id, setTimeout(() => sendNow(id), delay));
}

/** Sends a held message at once, without waiting out the rest of the undo time; does nothing for one already gone or failed. */
export function sendNow(id: number): void {
  const timer = timers.get(id);
  const fire = fires.get(id);
  if (timer === undefined || !fire) return;
  clearTimeout(timer);
  timers.delete(id);
  fires.delete(id);
  fire().then(
    () => set(items.filter((i) => i.id !== id)),
    (err) => set(items.map((i) => (i.id === id ? { ...i, state: "failed", error: (err as Error).message } : i))),
  );
}

/** Cancels a send that has not gone out yet, or clears a failed one. */
export function dropSend(id: number): void {
  const timer = timers.get(id);
  if (timer !== undefined) clearTimeout(timer);
  timers.delete(id);
  fires.delete(id);
  set(items.filter((i) => i.id !== id));
}

const subscribe = (l: () => void): (() => void) => (listeners.add(l), () => void listeners.delete(l));

export const pendingSends = (): PendingSend[] => items;
export const usePendingSends = (): PendingSend[] => useSyncExternalStore(subscribe, pendingSends);

/** Test hook: forget everything. */
export function resetPendingSends(): void {
  timers.forEach(clearTimeout);
  timers.clear();
  fires.clear();
  items = [];
}

// Keeping your place in a list. Opening a pane, a session or an alert unmounts the list it came from, and coming
// back started it at the top: the usage log's walk (open a pane, read it, go back, take the next one) paid that on
// every step. The place each list was left at is held for this visit, and for the next one while it follows within
// half an hour: a phone that killed the app between two panes comes back to the same place, while a morning's
// first start opens at the top again.

/** Where each list was last left. */
const places = new Map<string, number>();

/** Where each transcript was last left being read. */
const spots = new Map<string, Spot>();

/** Where the places are kept between visits of the app. */
export const STORE_KEY = "em-pi.scroll-places";

/** Where the reading spots are kept between visits of the app. */
export const SPOT_KEY = "em-pi.reading-spots";

/** How long a left place still counts as "where you were". Past this the lists have changed too much (panes
 * closed, runs arrived) for the old place to be the right one, and each list starts at the top again. */
export const PLACE_FRESH_MS = 30 * 60 * 1000;

/** The next store write is not sooner than this, so a flick's sixty scroll events cost one write, not sixty. */
const WRITE_EVERY_MS = 500;
let nextWrite = 0;
let nextSpotWrite = 0;

/** The message a transcript was left at, and how far below the top of the view its first line sat
 * (negative: the message runs off the top of the screen). */
export interface Spot {
  id: string;
  offset: number;
}

/** The places kept in a stored line, as a fresh visit would read them: none when the line is missing, corrupt,
 * or older than the wait; a fractional place is the whole pixels above it, and an unusable one is dropped. */
export function storedPlaces(raw: string | null, now: number): [string, number][] {
  if (!raw) return [];
  let read: { at?: unknown; places?: unknown };
  try {
    read = JSON.parse(raw);
  } catch {
    return [];
  }
  if (typeof read?.at !== "number" || now - read.at > PLACE_FRESH_MS || typeof read.places !== "object" || read.places === null) return [];
  const out: [string, number][] = [];
  for (const [key, top] of Object.entries(read.places as Record<string, unknown>)) {
    if (typeof top === "number" && Number.isFinite(top) && top >= 0) out.push([key, Math.floor(top)]);
  }
  return out;
}

/** The spots kept in a stored line, as a fresh visit would read them: none when the line is missing, corrupt or
 * older than the wait; a spot without a message or with an unusable offset is dropped. */
export function storedSpots(raw: string | null, now: number): [string, Spot][] {
  if (!raw) return [];
  let read: { at?: unknown; spots?: unknown };
  try {
    read = JSON.parse(raw);
  } catch {
    return [];
  }
  if (typeof read?.at !== "number" || now - read.at > PLACE_FRESH_MS || typeof read?.spots !== "object" || read.spots === null) return [];
  const out: [string, Spot][] = [];
  for (const [key, v] of Object.entries(read.spots as Record<string, unknown>)) {
    const s = v as { id?: unknown; offset?: unknown } | null;
    if (s && typeof s.id === "string" && s.id && typeof s.offset === "number" && Number.isFinite(s.offset)) out.push([key, { id: s.id, offset: Math.round(s.offset) }]);
  }
  return out;
}

let hydrated = false;
function hydrate(): void {
  if (hydrated) return;
  hydrated = true;
  try {
    for (const [key, top] of storedPlaces(localStorage.getItem(STORE_KEY), Date.now())) places.set(key, top);
  } catch {}
  try {
    for (const [key, spot] of storedSpots(localStorage.getItem(SPOT_KEY), Date.now())) spots.set(key, spot);
  } catch {}
}

/** Remember that the list named `key` is showing from `top` pixels of its content. An unusable number (no
 * signal, a bounce above the top) is the top of the list, which is the same as asking for nothing. */
export function rememberPlace(key: string, top: number): void {
  hydrate();
  places.set(key, Number.isFinite(top) && top > 0 ? Math.floor(top) : 0);
  const now = Date.now();
  if (now < nextWrite) return;
  nextWrite = now + WRITE_EVERY_MS;
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ at: now, places: Object.fromEntries(places) }));
  } catch {}
}

/** Where the list was left; a list nobody scrolled asks for nothing. */
export function placeOf(key: string): number {
  hydrate();
  return places.get(key) ?? 0;
}

/** Drop a kept place so the next visit starts at the top (or lands at an anchor jump). */
export function forgetPlace(key: string): void {
  hydrate();
  if (!places.delete(key)) return;
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ at: Date.now(), places: Object.fromEntries(places) }));
  } catch {}
}

function writeSpots(): void {
  try {
    localStorage.setItem(SPOT_KEY, JSON.stringify({ at: Date.now(), spots: Object.fromEntries(spots) }));
  } catch {}
}

/** Remember that the transcript of `key` is showing message `id` from `offset` pixels below its top. */
export function rememberSpot(key: string, spot: Spot): void {
  hydrate();
  spots.set(key, { id: spot.id, offset: Math.round(spot.offset) });
  const now = Date.now();
  if (now < nextSpotWrite) return;
  nextSpotWrite = now + WRITE_EVERY_MS;
  writeSpots();
}

/** Where the transcript was left being read; a reader who never stopped short of the newest message asks for
 * nothing and gets the newest messages again. */
export function spotOf(key: string): Spot | null {
  hydrate();
  return spots.get(key) ?? null;
}

/** The reader is back at the newest message: the next visit should start there too, not at an older spot. */
export function forgetSpot(key: string): void {
  hydrate();
  if (!spots.delete(key)) return;
  writeSpots();
}

/** Where coming back lands: the place left, never past the bottom of what the list shows now — a pane closed
 * while you read it, so the list is shorter than the place you left. */
export function landing(top: number, scrollHeight: number, clientHeight: number): number {
  const room = Math.max(0, Math.floor(scrollHeight) - Math.floor(clientHeight));
  return Math.max(0, Math.min(Math.floor(top), room));
}

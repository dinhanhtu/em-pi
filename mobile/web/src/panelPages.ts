// Keeping an embedded panel on the place you left it. The Pi's dashboard is several pages (player, library,
// browse, Bluetooth, Wi-Fi, system), and the panel always mounted its top: leaving to check a pane and coming back,
// or tapping Reload, dropped the visit at the player again. The page each panel was last standing on, and how far
// down it was scrolled, are kept for this visit and for the week after, so the Wi-Fi page you were reading comes
// back at the spot you had read to.

/** Where the panel pages are kept between visits of the app. */
export const PANEL_PAGE_KEY = "em-pi.panel-pages";

/** How long a left page still counts as "where you were". A panel page is a habit rather than a moving list, so it
 * outlives a day; past a week the upstream may have changed its pages, and the panel opens at its top again. */
export const PANEL_PAGE_FRESH_MS = 7 * 24 * 60 * 60 * 1000;

/** The page a panel was last left on, and how far down it stood. */
export type PanelPlace = { page: string; y: number };

/** The furthest down a kept place can put a frame: past any page the panel serves is a broken write, and the frame
 * would only open at the bottom of nothing. */
const PANEL_Y_MAX = 1_000_000;

function keptY(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(Math.max(Math.round(value), 0), PANEL_Y_MAX) : 0;
}

const places = new Map<string, PanelPlace>();

/** The places kept in a stored line, as a fresh visit reads them: none when the line is missing, corrupt or older
 * than the wait; a value that is not a place of this app (a full address, another host, a number) is dropped. A
 * line written before the scroll was kept holds a bare page — that place comes back at its top. */
export function storedPanelPlaces(raw: string | null, now: number): [string, PanelPlace][] {
  if (!raw) return [];
  let read: { at?: unknown; pages?: unknown };
  try {
    read = JSON.parse(raw);
  } catch {
    return [];
  }
  if (typeof read?.at !== "number" || now - read.at > PANEL_PAGE_FRESH_MS || typeof read.pages !== "object" || read.pages === null) return [];
  const out: [string, PanelPlace][] = [];
  for (const [name, value] of Object.entries(read.pages as Record<string, unknown>)) {
    if (typeof value === "string") {
      if (value.startsWith("/") && !value.startsWith("//")) out.push([name, { page: value, y: 0 }]);
      continue;
    }
    if (typeof value !== "object" || value === null) continue;
    const { page, y } = value as { page?: unknown; y?: unknown };
    if (typeof page !== "string" || !page.startsWith("/") || page.startsWith("//")) continue;
    out.push([name, { page, y: keptY(y) }]);
  }
  return out;
}

let hydrated = false;
function hydrate(): void {
  if (hydrated) return;
  hydrated = true;
  try {
    for (const [name, place] of storedPanelPlaces(localStorage.getItem(PANEL_PAGE_KEY), Date.now())) places.set(name, place);
  } catch {}
}

/** Remember that the panel named `name` stands on `page` (an address the frame reports) scrolled `y` down; `null` —
 * the panel's top, an internal read, a page outside the panel — is no place to come back to, so it clears what was
 * kept. A page reported by the frame itself is a new document at its top, so its scroll comes with it as 0. */
export function rememberPanelPlace(name: string, page: string | null, y = 0): void {
  hydrate();
  if (page) places.set(name, { page, y: keptY(y) });
  else places.delete(name);
  try {
    localStorage.setItem(PANEL_PAGE_KEY, JSON.stringify({ at: Date.now(), pages: Object.fromEntries(places) }));
  } catch {}
}

/** Where to open the panel: the page somebody left it at and the spot on it; none when nobody left it anywhere. */
export function panelPlace(name: string): PanelPlace | null {
  hydrate();
  return places.get(name) ?? null;
}

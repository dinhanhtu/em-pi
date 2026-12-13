// Keeping an embedded panel on the page you left it at. The Pi's dashboard is several pages (player, library,
// browse, Bluetooth, Wi-Fi, system), and the panel always mounted its top: leaving to check a pane and coming back,
// or tapping Reload, dropped the visit at the player again. The page each panel was last standing on is kept for
// this visit and for the week after, so the Wi-Fi page you were reading is what comes back.

/** Where the panel pages are kept between visits of the app. */
export const PANEL_PAGE_KEY = "em-pi.panel-pages";

/** How long a left page still counts as "where you were". A panel page is a habit rather than a moving list, so it
 * outlives a day; past a week the upstream may have changed its pages, and the panel opens at its top again. */
export const PANEL_PAGE_FRESH_MS = 7 * 24 * 60 * 60 * 1000;

/** The page each panel was last left on. */
const pages = new Map<string, string>();

/** The pages kept in a stored line, as a fresh visit would read them: none when the line is missing, corrupt or
 * older than the wait; a value that is not a page of this app (a full address, another host, a number) is dropped. */
export function storedPanelPages(raw: string | null, now: number): [string, string][] {
  if (!raw) return [];
  let read: { at?: unknown; pages?: unknown };
  try {
    read = JSON.parse(raw);
  } catch {
    return [];
  }
  if (typeof read?.at !== "number" || now - read.at > PANEL_PAGE_FRESH_MS || typeof read.pages !== "object" || read.pages === null) return [];
  const out: [string, string][] = [];
  for (const [name, value] of Object.entries(read.pages as Record<string, unknown>)) {
    if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) continue;
    out.push([name, value]);
  }
  return out;
}

let hydrated = false;
function hydrate(): void {
  if (hydrated) return;
  hydrated = true;
  try {
    for (const [name, page] of storedPanelPages(localStorage.getItem(PANEL_PAGE_KEY), Date.now())) pages.set(name, page);
  } catch {}
}

/** Remember that the panel named `name` stands on `page` (an address the frame reports); `null` — the panel's top,
 * an internal read, a page outside the panel — is no place to come back to, so it clears what was kept. */
export function rememberPanelPage(name: string, page: string | null): void {
  hydrate();
  if (page) pages.set(name, page);
  else pages.delete(name);
  try {
    localStorage.setItem(PANEL_PAGE_KEY, JSON.stringify({ at: Date.now(), pages: Object.fromEntries(pages) }));
  } catch {}
}

/** The page to open the panel at; none when nobody left it anywhere. */
export function panelPage(name: string): string | null {
  hydrate();
  return pages.get(name) ?? null;
}

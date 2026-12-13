// A fresh opening lands on the tab you last stood on. The lists keep the place you left them at, a transcript
// reopens where you left reading, and the Pi panel comes back on its last page — but the app itself always opened
// at Panes, so a phone that lives in Tasks or Stats paid a tap on every reopening. The tab of the bottom bar that
// was last shown is kept for a week, and a fresh open lands there. A detour (a pane, a session, a panel) is not a
// tab and does not replace it; a deep link, a bookmark or a reload names its own page and always wins. The same kept
// tab is where a detour's *Back* returns, so a panel opened over Tasks closes back over Tasks instead of Panes.

import type { Route } from "./types.ts";

/** Where the last tab is kept between visits of the app. */
export const TAB_KEY = "em-pi.last-tab";

/** How long a left tab still counts as "where you were". A tab is a habit rather than a moment, so it outlives a
 * day; past a week the app opens at Panes again. */
export const TAB_FRESH_MS = 7 * 24 * 60 * 60 * 1000;

/** The tabs of the bottom bar — the only pages a fresh opening can land on. */
export const NAV_TABS = ["panes", "sessions", "tasks", "stats"] as const;
export type NavTab = (typeof NAV_TABS)[number];

/** A value from storage or from the router is one of this app's tabs, not a detour view and not junk. */
function isTab(value: unknown): value is NavTab {
  return typeof value === "string" && NAV_TABS.some((tab) => tab === value);
}

/** The tab kept in a stored line, as a fresh visit would read it: none when the line is missing, corrupt or older
 * than the wait; a value that is not a tab of this app (a detour view, a panel name, a number) is dropped. */
export function storedTab(raw: string | null, now: number): NavTab | null {
  if (!raw) return null;
  let read: { at?: unknown; tab?: unknown };
  try {
    read = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof read?.at !== "number" || now - read.at > TAB_FRESH_MS) return null;
  const tab = read.tab;
  return isTab(tab) ? tab : null;
}

/** Remember that the tab `name` is what you are looking at; a detour view keeps the tab you came from. */
export function rememberTab(name: Route["name"]): void {
  if (!isTab(name)) return;
  try {
    localStorage.setItem(TAB_KEY, JSON.stringify({ at: Date.now(), tab: name }));
  } catch {}
}

/** The tab a fresh opening should land on; none when nobody left the app on one. */
export function landingTab(): NavTab | null {
  try {
    return storedTab(localStorage.getItem(TAB_KEY), Date.now());
  } catch {
    return null;
  }
}

/** Where a detour's *Back* returns. The app lands on the tab you last stood on, and a panel, an inbox or a list
 * opened from that tab should close back over it too — not always Panes. With no kept tab (a fresh device, a stale
 * line) that is Panes, as it has always been. */
export function backTabHash(): string {
  return `#/${landingTab() ?? "panes"}`;
}

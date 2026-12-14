// A page left open keeps running the bundle it loaded, so a rebuild never reaches a phone that does not reload; these tell
// whether the server now serves another one. Pure so bun can test it.

const BUNDLE = /\/assets\/index-[A-Za-z0-9_-]+\.js/;

/** The main bundle an HTML page names, or null for any other page (the sign-in page, an error). */
export const bundleOf = (html: string): string | null => BUNDLE.exec(html)?.[0] ?? null;

/** Only two known, different bundles count: a dev server or a page that names none never asks for a reload. */
export const isNewBuild = (running: string | null, served: string | null): boolean => running !== null && served !== null && running !== served;

/**
 * A new build is taken without asking only where a reload loses nothing: the pane list or a pane on return to the app, with no
 * box being typed in and none holding text (a pane keeps its composer draft, but a half-written queue message or a search
 * lives only in its box). 3 of the 6 reloads tapped on a pane since the list started doing this were a pane page's banner.
 */
export const reloadsQuietly = (screen: string, focusedTag: string, boxHoldsText: boolean): boolean =>
  (screen === "panes" || screen === "pane") && !boxHoldsText && !["INPUT", "TEXTAREA", "SELECT"].includes(focusedTag.toUpperCase());

/**
 * A build the banner already offered is taken when the person moves to a quiet screen (a tap on a pane or the list is a natural
 * break, and a reload keeps the place: the hash, the scroll and each draft live in the URL or on the phone). "Not now" is honoured.
 */
export const reloadsOnMove = (offered: string | null, declined: string | null, screen: string, focusedTag: string, boxHoldsText: boolean): boolean =>
  offered !== null && offered !== declined && reloadsQuietly(screen, focusedTag, boxHoldsText);

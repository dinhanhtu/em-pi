// A page left open keeps running the bundle it loaded, so a rebuild never reaches a phone that does not reload; these tell
// whether the server now serves another one. Pure so bun can test it.

const BUNDLE = /\/assets\/index-[A-Za-z0-9_-]+\.js/;

/** The main bundle an HTML page names, or null for any other page (the sign-in page, an error). */
export const bundleOf = (html: string): string | null => BUNDLE.exec(html)?.[0] ?? null;

/** Only two known, different bundles count: a dev server or a page that names none never asks for a reload. */
export const isNewBuild = (running: string | null, served: string | null): boolean => running !== null && served !== null && running !== served;

/** A new build is taken without asking only where a reload loses nothing: the pane list on return to the app, with no box being typed in. */
export const reloadsQuietly = (screen: string, focusedTag: string): boolean =>
  screen === "panes" && !["INPUT", "TEXTAREA", "SELECT"].includes(focusedTag.toUpperCase());

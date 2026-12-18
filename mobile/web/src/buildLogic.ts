// A page left open keeps running the bundle it loaded, so a rebuild never reaches a phone that does not reload; these tell
// whether the server now serves another one. Pure so bun can test it.

const BUNDLE = /\/assets\/index-[A-Za-z0-9_-]+\.js/;

/** The main bundle an HTML page names, or null for any other page (the sign-in page, an error). */
export const bundleOf = (html: string): string | null => BUNDLE.exec(html)?.[0] ?? null;

/** Only two known, different bundles count: a dev server or a page that names none never asks for a reload. */
export const isNewBuild = (running: string | null, served: string | null): boolean => running !== null && served !== null && running !== served;

/** Screens where a reload loses nothing: the choices live in the URL, on the phone or on the server, Explorer reopens its folder and file (`explorerMemory`), and a Console's runs live on the server. */
const QUIET_SCREENS = new Set(["panes", "pane", "stats", "tasks", "projects", "inbox", "monitor", "explorer", "console"]);

/**
 * A new build is taken without asking only where a reload loses nothing, on return to the app, with no box being typed in and
 * none holding text (a pane keeps its composer draft, but a half-written queue message or a search lives only in its box).
 * Rows LQ and LX took the list and a pane; the banner was still tapped 13 times in two days on the Pi panel, 4 on Stats,
 * and on Tasks and Projects, after each dashboard restart; the log still held one on Explorer and one on Console.
 */
export const reloadsQuietly = (screen: string, focusedTag: string, boxHoldsText: boolean): boolean =>
  QUIET_SCREENS.has(screen) && !boxHoldsText && !["INPUT", "TEXTAREA", "SELECT"].includes(focusedTag.toUpperCase());

/**
 * A build the banner already offered is taken when the person moves to a quiet screen (a tap on one of those screens is a natural
 * break, and a reload keeps the place: the hash, the scroll and each draft live in the URL or on the phone). "Not now" is honoured.
 */
export const reloadsOnMove = (offered: string | null, declined: string | null, screen: string, focusedTag: string, boxHoldsText: boolean): boolean =>
  offered !== null && offered !== declined && reloadsQuietly(screen, focusedTag, boxHoldsText);

export const IDLE_RELOAD_MS = 30_000;

/**
 * A build the banner offered is also taken when the person has touched nothing for 30 s on a quiet screen. The banner was still tapped
 * about 20 times a day on the list and a pane, where the person stays while agents rebuild (no return to the app, no move to another screen);
 * a microphone that is recording or transcribing holds its audio in the page, so it is never cut off.
 */
export const reloadsWhenIdle = (
  offered: string | null, declined: string | null, screen: string, focusedTag: string, boxHoldsText: boolean, idleMs: number, micBusy: boolean,
): boolean => idleMs >= IDLE_RELOAD_MS && !micBusy && reloadsOnMove(offered, declined, screen, focusedTag, boxHoldsText);

/** The reload button's words: after a tap the page takes a second or more to come back through the tunnel, and with nothing changing the button was hit four times in one second (a rage tap in the usage log). */
export const reloadButton = (reloading: boolean): { label: string; disabled: boolean } =>
  reloading ? { label: "Reloading…", disabled: true } : { label: "Reload", disabled: false };

/**
 * Whether a reload would drop what a box holds. A box whose text is also saved on the phone (the pane composer's draft) loses nothing:
 * counting it kept the banner on nearly every pane, where an agent's suggested message fills the box.
 */
export const holdsUnsavedText = (boxes: { value: string; kept: boolean }[]): boolean => boxes.some((b) => b.value !== "" && !b.kept);

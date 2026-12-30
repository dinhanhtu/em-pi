// Naming what the person did, without ever reading what they typed or what an agent printed: pure so bun can test it.

import { parseHash } from "./hash.ts";
import { agoLabel } from "./logic.ts";

export interface Tapped {
  tag: string;
  aria: string | null;
  title: string | null;
  /** A label the page sets on purpose; wins over everything. */
  track: string | null;
  text: string;
  /** For a label: the name of the control inside it (a menu or box), whose own words say what was tapped. */
  control?: string | null;
  /** The first class, the fallback for a button whose text is data (a pane or session name). */
  cls: string;
}

const SHORT = 24;

/** What comes after a colon is data ("Send the suggested message: <the message>") and a word with a slash or dot is a path or file name. */
const scrub = (label: string): string =>
  label.split(":")[0]!.split(/\s+/).filter((w) => !/[/\\@]|\w\.\w|^\.\w/.test(w)).join(" ").trim();

/** Only plain words (after an optional "+ ") and counts read as a label, with a trailing ? or … for a confirm or a busy state ("Run it?", "Sending…"); a pane name, path or number-first counter is data and falls through to tag and class. */
const LABEL_TEXT = /^(\+ )?[A-Za-z][A-Za-z0-9 ']*[?…]?$/;

/** A button's name: its own label if it has one, else its text when it reads as a label, else its tag and class. */
export function tapLabel(t: Tapped): string {
  if (t.track) return t.track.trim().slice(0, 60);
  const named = scrub(t.aria || t.title || t.control || "");
  if (named) return named.slice(0, 60);
  const text = t.text.replace(/\s+/g, " ").trim();
  if (text && text.length <= SHORT && LABEL_TEXT.test(text)) return text;
  return t.cls ? `${t.tag}.${t.cls}` : t.tag;
}

/** The screen a location hash shows: its route name, never its pane or session id. */
export const screenName = (hash: string): string => parseHash(hash).name;

/** A request named by method and path with ids dropped, so one failing route counts as one thing. */
export function apiLabel(method: string, url: string, status: number): string {
  const path = url.split("?")[0]!.replace(/\/[^/]*\d[^/]*(?=\/|$)/g, "/:id");
  return `${method.toUpperCase()} ${path} ${status}`;
}

// Answers the page asks for and handles itself: an agent that is busy ("try again when it is idle", which whenIdle waits out
// with a retry every few seconds) a pane with no session to read (it shows its screen instead) and the one poll of a pane's ask or account that lands just after its agent exited or the pane closed (the view drops the panel on its next refresh; the text client reads the ask beside the screen, so a closed pane answers both 404) a session whose file is gone (the transcript says so and stops asking) and a Remove of a pane that is already gone (the list refreshes) and a gate answered, withdrawn or expired before the tap arrived (the card says so) and an approval answered elsewhere before the tap arrived (the panel says so and re-reads) and the one screen or suggestion read that finds the open pane gone (the view then stops polling and offers the way back; the Console and approval panels end their own poll on that 404 and the Console chip's badge stops with the pane view's closed notice). Logged, they were 157 of 256 failures; one stale page that kept asking for a closed pane's suggestion added 426 more.
const EXPECTED = /^(POST \/api\/panes\/[^/]+\/(detect-account|pin-account|compact|model) 409|POST \/api\/panes\/[^/]+\/remove 404|GET \/api\/panes\/[^/]+\/(session|screen|ghost|approval|ask|account|console|console\/badge|explorer\/file) 404|GET \/api\/panes\/[^/]+\/(ask|account) 403|GET \/api\/sessions\/[^/]+ 404|POST \/api\/gates\/[^/]+\/answer 409|POST \/api\/panes\/[^/]+\/approval 409|POST \/api\/panes\/[^/]+\/ask 410)$/;

/** Whether a failed request says something about the app (a lapsed sign-in, the usage report itself and the expected refusals above do not). */
export const worthReporting = (status: number, url: string, method = "GET"): boolean =>
  status >= 400 && status !== 401 && !url.startsWith("/api/usage") && !EXPECTED.test(apiLabel(method, url, status));

/** The tunnel's own 502-504 page means the dashboard was down (a restart takes about 3 s), not that a route failed: every poll
 *  on screen hit it at once, 288 of a week's 687 failed requests. Only the first such answer after a real one is logged, as one outage. */
export class Outage {
  private down = false;

  /** The label to log for this answer, or null: a gateway page opens an outage once, any answer from the dashboard closes it.
   *  A 524 is not an outage: the dashboard was up and one request ran past the tunnel's 100 s, so it is logged with its `route` (20 in a day, none naming the slow one). */
  seen(status: number, gatewayPage: boolean, route = ""): string | null {
    if (gatewayPage && status === 524 && route) return route;
    const first = gatewayPage && !this.down;
    this.down = gatewayPage;
    return first ? `Dashboard unreachable ${status}` : null;
  }
}

/** Three hits on one control within a second: it looks like the tap did nothing.
 *  Controls that share a name (every saved message is "Saved message up") are told apart by `key`, so tapping through several is not a rage tap. */
export class RageTaps {
  private hits: { key: unknown; at: number }[] = [];

  /** On a keyboard row (`typing`) a run of the same key is how a menu is walked or text deleted, so it never counts. */
  hit(key: unknown, now: number, typing = false): boolean {
    if (typing) return false;
    this.hits = [...this.hits.filter((h) => now - h.at < 1000 && h.key === key), { key, at: now }];
    if (this.hits.length < 3) return false;
    this.hits = [];
    return true;
  }
}

/**
 * A script error's name and the screen it happened on. The log keeps 80 characters, and a production React error begins with
 * a long "visit https://react.dev/errors/310 for the full message" tail, so the screen used to be cut off: the one crash that
 * kept coming back (#310) could not be placed on a screen. The screen is a view name, never a pane or a path.
 */
export function errorLabel(message: string, screen: string): string {
  const react = /Minified React error #(\d+)/.exec(message);
  const name = react ? `React error #${react[1]}` : message.trim().replace(/^Uncaught\s+/, "") || "script error";
  const where = ` in ${screen}`;
  return `${name.slice(0, Math.max(0, 80 - where.length))}${where}`;
}

/** A click on a text box or menu is typing or choosing, not a tap on a control; a checkbox or radio still is one. */
export const isFieldTap = (tag: string, type: string): boolean =>
  tag === "textarea" || tag === "select" || (tag === "input" && type !== "checkbox" && type !== "radio");

/** A tap on a label's text makes the browser click its checkbox too, so one tap would be logged twice: the second click on one label within this window is that echo. */
const ECHO_MS = 100;
export class LabelEcho {
  private last: { el: unknown; at: number } | null = null;

  isEcho(el: unknown, now: number): boolean {
    const echo = this.last !== null && this.last.el === el && now - this.last.at < ECHO_MS;
    this.last = echo ? null : { el, at: now };
    return echo;
  }
}

/** The line under a ranked row: screen time if it has any, and when it last happened, which tells a problem fixed days ago (the log still counts it for a week) from one still going. */
export const usageRowSub = (r: { last: number; seconds?: number; quick?: number; bounced?: number }, unit: string, mins: (s: number) => string, now = Date.now()): string =>
  [r.seconds === undefined ? "" : `${mins(r.seconds)} ${unit}`.trim(), r.quick ? `${r.quick} left within 3 s` : "", r.bounced ? `${r.bounced} went straight back` : "", `last ${agoLabel(r.last, now)}`].filter(Boolean).join(" · ");

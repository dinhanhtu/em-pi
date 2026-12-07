// Naming what the person did, without ever reading what they typed or what an agent printed: pure so bun can test it.

import { parseHash } from "./hash.ts";

export interface Tapped {
  tag: string;
  aria: string | null;
  title: string | null;
  /** A label the page sets on purpose; wins over everything. */
  track: string | null;
  text: string;
  /** The first class, the fallback for a button whose text is data (a pane or session name). */
  cls: string;
}

const SHORT = 24;

/** A button's name: its own label if it has one, else its text when short enough to be a label rather than a title, else its tag and class. */
export function tapLabel(t: Tapped): string {
  const named = t.track || t.aria || t.title;
  if (named) return named.trim().slice(0, 60);
  const text = t.text.replace(/\s+/g, " ").trim();
  if (text && text.length <= SHORT) return text;
  return t.cls ? `${t.tag}.${t.cls}` : t.tag;
}

/** The screen a location hash shows: its route name, never its pane or session id. */
export const screenName = (hash: string): string => parseHash(hash).name;

/** A request named by method and path with ids dropped, so one failing route counts as one thing. */
export function apiLabel(method: string, url: string, status: number): string {
  const path = url.split("?")[0]!.replace(/\/[^/]*\d[^/]*(?=\/|$)/g, "/:id");
  return `${method.toUpperCase()} ${path} ${status}`;
}

/** Whether a failed request says something about the app (a lapsed sign-in and the usage report itself do not). */
export const worthReporting = (status: number, url: string): boolean => status >= 400 && status !== 401 && !url.startsWith("/api/usage");

/** Three hits on one control within a second: it looks like the tap did nothing. */
export class RageTaps {
  private hits: { label: string; at: number }[] = [];

  hit(label: string, now: number): boolean {
    this.hits = [...this.hits.filter((h) => now - h.at < 1000 && h.label === label), { label, at: now }];
    if (this.hits.length < 3) return false;
    this.hits = [];
    return true;
  }
}

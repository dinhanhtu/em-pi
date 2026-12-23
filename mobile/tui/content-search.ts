// Searching what was said inside sessions from the text client, as the phone's "Search inside sessions" does: the server
// (/api/search) looks through the latest sessions of every agent, whichever way their panes were started, and a result opens
// at its message. The phone's wording, highlighting and "what was covered" note are reused.

import { agoLabel, highlightParts, searchedNote } from "../web/src/logic.ts";
import type { Found, Hit, SessionAgent, SessionHits } from "../web/src/types.ts";
import type { Api } from "./api.ts";
import { PALETTE, paintRow, selectRow, t } from "./theme.ts";
import { windowStart } from "./views.ts";

export type SearchScope = "all" | SessionAgent;
export const SCOPES: readonly SearchScope[] = ["all", "omp", "agy", "claude"];

/** The least the server accepts; a shorter query would match nearly everything. */
export const MIN_QUERY = 2;

export interface SearchState {
  text: string;
  scope: SearchScope;
  found: Found | null;
  /** The words `found` was searched for: the ones marked in the snippets, whatever has been typed since. */
  shown: string;
  sel: number;
  busy: boolean;
}

export const startSearch = (): SearchState => ({ text: "", scope: "all", found: null, shown: "", sel: 0, busy: false });

export interface HitPick {
  session: SessionHits;
  hit: Hit;
}

/** Every message found, in the order the results list them: the rows ↑↓ move through. */
export const searchPicks = (s: SearchState): HitPick[] => (s.found?.results ?? []).flatMap((session) => session.hits.map((hit) => ({ session, hit })));

/** Typing fills the box, Tab changes the agent searched, ↑↓ choose; "search", "open" and "back" are for the caller to act on. */
export function searchKey(s: SearchState, k: string): "search" | "open" | "back" | "short" | null {
  const query = s.text.trim();
  if (k === "esc") {
    if (s.text === "") return "back";
    s.text = "";
  } else if (k === "enter") {
    if (query.length < MIN_QUERY) return s.found && searchPicks(s).length ? "open" : "short";
    return s.found && query === s.shown ? (searchPicks(s).length ? "open" : null) : "search";
  } else if (k === "up") s.sel = Math.max(0, s.sel - 1);
  else if (k === "down") s.sel = Math.min(Math.max(0, searchPicks(s).length - 1), s.sel + 1);
  else if (k === "tab" || k === "shift-tab") {
    s.scope = SCOPES[(SCOPES.indexOf(s.scope) + (k === "tab" ? 1 : SCOPES.length - 1)) % SCOPES.length]!;
    return s.found && query.length >= MIN_QUERY ? "search" : null; // results shown for another agent would be read as this one's
  } else if (k === "backspace") s.text = [...s.text].slice(0, -1).join("");
  else if ([...k].length === 1) s.text += k;
  return null;
}

export async function searchSessions(api: Pick<Api, "get">, query: string, scope: SearchScope): Promise<Found> {
  const params = new URLSearchParams({ q: query });
  if (scope !== "all") params.set("agent", scope);
  return api.get<Found>(`/api/search?${params}`);
}

/** The path of a session read from the hit's message on, oldest first; older ones load by the transcript's own `o`. */
export const hitPath = (p: HitPick): string => `/api/sessions/${encodeURIComponent(p.session.id)}?after=${p.hit.at}&limit=40`;

const marked = (text: string, query: string): string => highlightParts(text.replace(/\s+/g, " "), query).map((p) => (p.hit ? t.yellow(p.text) : t.soft(p.text))).join("");

export function searchLines(s: SearchState, rows: number, w: number): string[] {
  const scopes = SCOPES.map((a) => t.pill(a === "all" ? "every agent" : a, a === s.scope)).join("");
  const head = [
    t.accent("Search inside sessions"),
    `${t.muted("Agent:")} ${scopes}`,
    paintRow(`${t.cyan("/")}${t.fg(s.text)}${t.cyan("▌")}`, w, PALETTE.darkTitanium),
  ];
  if (s.busy) return [...head, t.muted("  Searching the latest sessions…")];
  if (!s.found) return [...head, t.muted(`  Type at least ${MIN_QUERY} letters and press Enter.`)];
  head.push(t.muted(`  ${searchedNote(s.found)}`));
  const out: string[] = [];
  let at = 0;
  let selected = 0;
  for (const r of s.found.results) {
    out.push(`${t.fg(r.project)} ${t.pink(r.agent)} ${t.muted(`· ${r.title} · ${agoLabel(r.updated)}`)}`);
    for (const h of r.hits) {
      if (at === s.sel) selected = out.length;
      out.push(selectRow(marked(h.snippet, s.shown), at === s.sel, w));
      at++;
    }
  }
  const room = Math.max(1, rows - head.length);
  const from = windowStart(selected, out.length, room, 1);
  return [...head, ...out.slice(from, from + room)];
}

export const searchHint = (s: SearchState): string => (s.busy ? "Searching…" : "type words · Enter search/open · ↑↓ choose · Tab agent · Esc back");

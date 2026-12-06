// The suggested next message omp and Claude Code draw in their empty input box, in dim text with the cursor in front of it,
// so the phone can put it in its own message box. A plain capture cannot tell it from a typed draft (composer.ts drops it
// for that reason); the cursor can: after a typed draft the cursor is at its end, in front of a suggestion it is at the start.

import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const RULE = /^\s*[─━]{20,}\s*$/;
const MAX_COMPOSER_LINES = 12;
const PROMPT = /^(\s*)[❯>]\s?/;

export interface Cursor {
  x: number;
  y: number;
}

/** The input box of a screen: the rows between its last two horizontal rules, and where the first one is. */
export function composerOf(screen: string): { row: number; lines: string[] } | null {
  const lines = screen.split("\n");
  const rules = lines.flatMap((l, i) => (RULE.test(l) ? [i] : []));
  if (rules.length < 2) return null;
  const top = rules.at(-2)!;
  const bottom = rules.at(-1)!;
  return bottom - top < 2 || bottom - top > MAX_COMPOSER_LINES + 1 ? null : { row: top + 1, lines: lines.slice(top + 1, bottom) };
}

/** Collapses runs of spaces, which a wrapped line leaves in different places than the stored text. */
const flat = (s: string): string => s.replace(/\s+/g, " ").trim();

/**
 * The suggestion on `screen` (the visible rows of an omp or Claude Code pane) with `cursor` as tmux reports it, or null when
 * the box is empty, holds a draft, or the cursor is not in front of the text. omp truncates the suggestion to the pane's width,
 * so `stored` (what omp recorded as the offer) supplies the whole text when it starts with what is shown.
 */
export function ghostIn(agent: "omp" | "claude", screen: string, cursor: Cursor, stored: string | null): string | null {
  const box = composerOf(screen);
  if (!box) return null;
  // Claude Code's session list has an input box of its own with a fixed placeholder; that is not a suggestion.
  if (agent === "claude" && /enter to open\s+·\s+space to reply/.test(screen)) return null;
  const first = box.lines[0] ?? "";
  const lead = agent === "claude" ? (PROMPT.exec(first)?.[0].length ?? 0) : first.length - first.trimStart().length;
  const shown = flat(box.lines.map((l, i) => (i === 0 ? l.slice(lead) : l)).join(" "));
  if (!shown || cursor.y !== box.row || cursor.x > lead) return null;
  if (agent === "claude") return shown;
  const seen = shown.replace(/(…|\.\.\.)$/, "");
  return stored !== null && flat(stored).startsWith(seen) ? stored : null;
}

const HISTORY = join(process.env.HOME ?? homedir(), ".omp", "agent", "history.db");

/** The newest suggestion omp offered in this session, or null when it was already accepted or there is none. */
export function latestOffer(sessionPath: string, db = HISTORY): string | null {
  if (!existsSync(db)) return null;
  let conn: Database | null = null;
  try {
    conn = new Database(db, { readonly: true });
    const row = conn
      .query("SELECT o.text AS text, a.offer_id AS accepted FROM composer_prediction_offers o LEFT JOIN composer_prediction_accepts a ON a.offer_id = o.id WHERE o.session_path = ? ORDER BY o.id DESC LIMIT 1")
      .get(sessionPath) as { text: string; accepted: number | null } | null;
    return row && row.accepted === null ? row.text : null;
  } catch {
    return null; // an older omp has no such table: no suggestion rather than an error
  } finally {
    conn?.close();
  }
}

// Which panes the Monitor's plan is for, in the text client: the phone's "Plan for these panes" boxes (`POST /api/monitor/panes`).
// Space or Enter ticks or unticks the pane under the cursor and saves at once, as a box does on the phone.

import type { MonPane } from "../web/src/monitorLogic.ts";
import { clip } from "./term.ts";
import { selectRow, t } from "./theme.ts";
import { windowStart } from "./views.ts";

export const PANES_PATH = "/api/monitor/panes";

export interface ScopeState {
  panes: MonPane[];
  /** The saved choice; null plans for every pane, including one opened later. */
  chosen: string[] | null;
  sel: number;
}

export type ScopeStep = "back" | { save: string[] | null } | { bad: string } | null;

export const startScope = (panes: MonPane[], chosen: string[] | null): ScopeState => ({ panes, chosen, sel: 0 });

/** A saved choice whose panes are all gone plans for every pane, as the server does, so the boxes show that. */
const live = (s: ScopeState): string[] | null => (s.chosen?.some((id) => s.panes.some((p) => p.paneId === id)) ? s.chosen : null);

export const scopeOn = (s: ScopeState, id: string): boolean => live(s)?.includes(id) ?? true;

/** One key: moves, or names the choice to save; the caller sends it. Ticking all of them saves null, and the last tick stays. */
export function scopeKey(s: ScopeState, k: string): ScopeStep {
  if (k === "q" || k === "esc") return "back";
  if (k === "up" || k === "k") s.sel = Math.max(0, s.sel - 1);
  else if (k === "down" || k === "j") s.sel = Math.min(s.panes.length - 1, s.sel + 1);
  else if (k === "a") return { save: null };
  else if (k === "enter" || k === " ") {
    const id = s.panes[s.sel]?.paneId;
    const now = s.panes.filter((p) => scopeOn(s, p.paneId) !== (p.paneId === id)).map((p) => p.paneId);
    if (!now.length) return { bad: "Keep at least one pane ticked." };
    return { save: now.length === s.panes.length ? null : now };
  }
  return null;
}

export function scopeLines(s: ScopeState, rows: number, w: number): string[] {
  const head = [`  ${t.accent("Plan for these panes")}  ${t.muted(live(s) ? "some" : "every pane, also one opened later")}`];
  const first = windowStart(s.sel, s.panes.length, Math.max(1, rows - head.length), 1);
  const list = s.panes.slice(first, first + Math.max(1, rows - head.length)).map((p, n) => {
    const on = scopeOn(s, p.paneId);
    return selectRow(`${on ? t.green("[x]") : t.muted("[ ]")} ${on ? t.fg(p.name) : t.soft(p.name)} ${t.muted(p.folder)}`, first + n === s.sel, w);
  });
  return [...head, ...list].map((r) => clip(r, w));
}

export const scopeHint = "↑↓ choose · Space or Enter tick · a every pane · Esc back";

/** What a choice sends, and the words that say it was saved. */
export const scopeRequest = (ids: string[] | null): { path: string; body: unknown; done: string } => ({
  path: PANES_PATH,
  body: { paneIds: ids },
  done: ids ? `The plan is for ${ids.length} pane${ids.length === 1 ? "" : "s"}.` : "The plan is for every pane.",
});

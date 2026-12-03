// Pure list logic: no DOM, so it is unit-tested with bun.

import type { Entry, Pane, SessionRow, Status } from "./types.ts";

const RANK: Record<Status, number> = { attention: 0, working: 1, idle: 2 };

export const projectOf = (cwd: string): string => cwd.split("/").filter(Boolean).pop() || cwd;

/** Needs-you first, then working, then idle; most recent change first within a group. */
export function sortPanes(panes: Pane[]): Pane[] {
  return [...panes].sort((a, b) => RANK[a.status] - RANK[b.status] || b.lastChange - a.lastChange);
}

export const filterPanes = (panes: Pane[], showAll: boolean): Pane[] => (showAll ? panes : panes.filter((p) => p.agent !== null));

export function filterSessions(rows: SessionRow[], agent: "all" | "omp" | "agy", query: string): SessionRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter(
    (r) => (agent === "all" || r.agent === agent) && (!q || `${r.title} ${r.project} ${r.cwd}`.toLowerCase().includes(q)),
  );
}

export function timeAgo(ms: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

export const sizeLabel = (n: number): string => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export const STATUS_LABEL: Record<Status, string> = { attention: "needs you", working: "working", idle: "idle" };

export const agoLabel = (ms: number, now = Date.now()): string => {
  const t = timeAgo(ms, now);
  return t === "now" ? "just now" : `${t} ago`;
};

export type Block = { type: "entry"; entry: Entry } | { type: "tools"; entries: Entry[] };

/** Runs of tool calls and their results collapse into one block: a phone cannot read twenty of them. */
export function groupEntries(entries: Entry[]): Block[] {
  const blocks: Block[] = [];
  for (const entry of entries) {
    const last = blocks[blocks.length - 1];
    if (entry.kind === "tool" || entry.kind === "result") {
      if (last?.type === "tools") last.entries.push(entry);
      else blocks.push({ type: "tools", entries: [entry] });
    } else blocks.push({ type: "entry", entry });
  }
  return blocks;
}

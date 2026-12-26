import { ACTIVITY_WINDOW_MS, type ActivitySegment, activitySummary, subRows, worthShowing } from "../web/src/activityLogic.ts";
import { busyPanes, gatePanes } from "../web/src/gatePanes.ts";
import { paneTitle } from "../web/src/logic.ts";
import { projectOf } from "../web/src/routineLogic.ts";
import type { GateItem, KnownRoutine, Pane, Status } from "../web/src/types.ts";
import { clip } from "./term.ts";
import { fg, PALETTE, paintRow, t } from "./theme.ts";

const SHOWN = 6; // sub-agent rows under the selected pane
const BAR_MAX = 60;
const COLOR: Record<Status, string> = { working: PALETTE.green, attention: PALETTE.red, idle: PALETTE.muted };
const RANK: Record<Status, number> = { idle: 0, working: 1, attention: 2 };

/** The last half hour as one coloured cell per slice; a slice shows the most urgent status that touched it, so a run of seconds is not lost. */
export function activityCells(segments: ActivitySegment[], now: number, cells: number): (Status | null)[] {
  const start = now - ACTIVITY_WINDOW_MS;
  const slice = ACTIVITY_WINDOW_MS / cells;
  return Array.from({ length: cells }, (_, i) => {
    const a = start + i * slice;
    let top: Status | null = null;
    for (const g of segments) if (g.to > a && g.from < a + slice && (top === null || RANK[g.s] > RANK[top])) top = g.s;
    return top;
  });
}

export const activityBar = (segments: ActivitySegment[], now: number, cells: number): string =>
  activityCells(segments, now, cells).map((s) => (s ? fg(COLOR[s], "▬") : fg(PALETTE.subtleGray, "·"))).join("");

/** A job's count as a short bar, "▕███░░░▏ 4/25". */
function countBar(done: number, total: number, cells = 8): string {
  const full = Math.max(0, Math.min(cells, Math.round((done / total) * cells)));
  return `${fg(PALETTE.green, "█".repeat(full))}${fg(PALETTE.subtleGray, "░".repeat(cells - full))} ${done}/${total}`;
}

/**
 * The phone's activity strip as rows under a pane card: the half hour as a bar, the tool running now, the background jobs it waits on
 * and who it spawned. The selected card also lists the sub-agents; the others only count them.
 */
export function activityRows(p: Pick<Pane, "activity" | "tool" | "busy" | "subs" | "jobs" | "agent">, on: boolean, w: number, now = Date.now()): string[] {
  const segments = p.activity ?? [];
  const subs = p.subs ?? [];
  const jobs = p.jobs ?? [];
  const track = worthShowing(segments, p.busy && !!p.tool);
  const lead = on ? `${t.blue("│")}   ` : "    ";
  const row = (s: string) => (on ? paintRow(`${lead}${s}`, w, PALETTE.brushedTitanium) : clip(`${lead}${s}`, w));
  const out: string[] = [];
  if (track) {
    const summary = activitySummary(segments, now);
    out.push(row(activityBar(segments, now, Math.max(8, Math.min(BAR_MAX, w - 8)))));
    if (p.tool) out.push(row(`${t.purple(p.tool.name)} ${t.soft(p.tool.text)}`));
    else if (summary) out.push(row(t.muted(summary)));
  }
  for (const j of jobs) {
    const count = j.done !== null && j.total ? ` ${countBar(j.done, j.total)}` : "";
    out.push(row(`${t.purple(j.kind)} ${t.soft(j.label)}${count} ${t.muted(j.elapsed)}`));
  }
  if (subs.length) {
    const rows = subRows(subs);
    const going = rows.filter((r) => r.working).length;
    out.push(row(t.muted(`${p.agent ?? "agent"} spawned ${rows.length} sub-agent${rows.length === 1 ? "" : "s"}${going ? ` · ${going} working` : ""}`)));
    if (on) {
      for (const r of rows.slice(0, SHOWN)) out.push(row(`${"  ".repeat(r.depth)}${r.working ? t.green("●") : t.muted("○")} ${t.soft(r.name)}`));
      if (rows.length > SHOWN) out.push(row(t.muted(`+${rows.length - SHOWN} more`)));
    }
  }
  return out;
}

function stripRows({ shown, more }: { shown: Pane[]; more: number }, where: string, on: boolean, w: number): string[] {
  const out = shown.flatMap((p) => [clip(`    ${t.cyan(`@${paneTitle(p)}`)}`, w), ...activityRows({ ...p, subs: [] }, on, w)]);
  if (more) out.push(clip(`    ${t.muted(`+${more} more agent${more === 1 ? "" : "s"}${where}`)}`, w));
  return out;
}

/** The agents working in a folder, each with its strip. */
export const folderStrips = (panes: readonly Pane[], folder: string | null, on: boolean, w: number): string[] => stripRows(gatePanes(panes, folder), " in this project", on, w);

/** Under a routine's question: the agents working in that routine's project. */
export const gateStrips = (g: GateItem, known: readonly KnownRoutine[], panes: readonly Pane[], on: boolean, w: number): string[] =>
  folderStrips(panes, projectOf(known.find((k) => k.name === g.routine)), on, w);

/** Every agent working now, as in the phone's Devices screen; no rows when none has anything to show. */
export function busyStrips(panes: readonly Pane[], w: number): string[] {
  const rows = stripRows(busyPanes(panes), "", false, w);
  return rows.length ? ["", `  ${t.accent("Agents working now")}`, ...rows] : [];
}

// Routine history, time/duration formatting, step output (with markdown preview), and pane lookup for the TUI.

import type { OpenSession, Pane, RoutineRun } from "../web/src/types.ts";
import { markdownLines } from "./markdown.ts";
import { clip, pad } from "./term.ts";
import { PALETTE, selectRow, t } from "./theme.ts";

export type RoutineHistoryRun = RoutineRun & { usage?: { cost?: number; tokens?: number } | null };

export interface StepOutput {
  step: string;
  status?: string;
  output?: string;
  error?: string;
  startedAt?: number;
  finishedAt?: number;
}

export interface RunSession {
  step: string;
  id: string;
  paneId?: string;
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "—";
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (min < 60) return `${min}m${remSec > 0 ? `${remSec}s` : ""}`;
  const hr = Math.floor(min / 60);
  const remMin = min % 60;
  return `${hr}h${remMin > 0 ? `${remMin}m` : ""}`;
}

export function formatTime(ts?: number): string {
  if (!ts || !Number.isFinite(ts)) return "—";
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function statusBadge(status: string): string {
  if (status === "done" || status === "ok") return t.green("✓ done");
  if (status === "failed" || status === "error") return t.red("✗ fail");
  if (status === "running") return t.orange("● run ");
  if (status === "waiting" || status === "stopped") return t.cyan("⏸ wait");
  return t.muted(`· ${status}`);
}

/** Render the routine run history list with status, start time, duration, and cost. */
export function historyLines(routine: string, runs: RoutineHistoryRun[], sel: number, w: number): string[] {
  const out = [`${t.accent(routine)} ${t.muted(`· ${runs.length} run${runs.length === 1 ? "" : "s"}`)}`, ""];
  if (runs.length === 0) {
    out.push(t.muted("No runs recorded for this routine yet."));
    return out;
  }
  runs.forEach((r, i) => {
    const start = r.started ? Date.parse(r.started) : NaN;
    const end = r.finished ? Date.parse(r.finished) : NaN;
    const dur = Number.isFinite(start) && Number.isFinite(end) ? formatDuration(end - start) : Number.isFinite(start) ? formatDuration(Date.now() - start) : "—";
    const cost = r.usage?.cost != null ? `$${r.usage.cost.toFixed(3)}` : "";
    const meta = [formatTime(start), dur, cost].filter(Boolean).join(" · ");
    const line = `${statusBadge(r.status)}  ${t.bold(pad(r.key, Math.min(22, Math.max(10, w - 34))))} ${t.muted(meta)}`;
    const clipped = clip(line, Math.max(10, w - 2));
    out.push(selectRow(clipped, i === sel, w, PALETTE.borderAccent));
  });
  return out;
}

/** Render step outputs for a routine run, with optional markdown preview. */
export function outputLines(routine: string, runKey: string, steps: StepOutput[], mdPreview: boolean, w: number): string[] {
  const modeLabel = mdPreview ? t.cyan("MD") : t.muted("RAW");
  const out = [`${t.accent(routine)} ${t.muted(`· ${runKey}`)}  ${modeLabel}`, ""];
  if (steps.length === 0) {
    out.push(t.muted("No step output recorded for this run."));
    return out;
  }
  for (const s of steps) {
    const dur = s.startedAt && s.finishedAt ? ` (${formatDuration(s.finishedAt - s.startedAt)})` : "";
    out.push(clip(`${t.bold(s.step)} ${s.status ? statusBadge(s.status) : ""}${t.muted(dur)}`, w));
    if (s.error) out.push(clip(`  ${t.red(s.error)}`, w));
    const body = s.output?.trim();
    if (body) {
      const rendered = mdPreview ? markdownLines(body, Math.max(10, w - 2)) : body.split("\n").map((l) => clip(l, Math.max(10, w - 2)));
      for (const l of rendered) out.push(`  ${l}`);
    }
    out.push("");
  }
  return out;
}

/** Find an open pane matching any session in a routine run. */
export function findRunPane(
  sessions: RunSession[],
  openSessions: Map<string, OpenSession>,
  panes: Pane[],
): { paneId: string; title: string } | null {
  for (const s of sessions) {
    const direct = s.paneId ? panes.find((p) => p.paneId === s.paneId) : undefined;
    if (direct) return { paneId: direct.paneId, title: direct.name ?? direct.cwd.split("/").pop() ?? direct.paneId };
    const open = openSessions.get(s.id);
    if (open) {
      const p = panes.find((x) => x.paneId === open.paneId);
      return { paneId: open.paneId, title: p ? (p.name ?? p.cwd.split("/").pop() ?? p.paneId) : open.label };
    }
  }
  return null;
}

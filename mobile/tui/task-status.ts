// A task's status set from the text client, as the phone's status chips do (POST /api/em/tasks/status): `s` on a Tasks row or an
// open task lists the five statuses, a digit or Enter sets one. Setting the status it already has is not sent.

import type { Api } from "./api.ts";
import { queuedMove } from "./queued.ts";
import { t } from "./theme.ts";

/** The server's SETTABLE order (emtasks.ts), which is also the phone's chip order. */
export const STATUS_CHOICES = ["todo", "in-progress", "done", "blocked", "failed"] as const;

export interface TaskStatusPick {
  project: string;
  id: string;
  current: string;
  sel: number;
}

export const startStatusPick = (project: string, id: string, current: string): TaskStatusPick => ({
  project,
  id,
  current,
  sel: Math.max(0, STATUS_CHOICES.indexOf(current as (typeof STATUS_CHOICES)[number])),
});

/** One key in the picker: the status to set, "back", or null while still choosing. */
export function statusKey(s: TaskStatusPick, k: string): string | "back" | null {
  if (k === "q" || k === "esc") return "back";
  const digit = /^[1-5]$/.test(k) ? Number(k) - 1 : -1;
  if (digit >= 0) return STATUS_CHOICES[digit]!;
  if (k === "enter") return STATUS_CHOICES[s.sel]!;
  s.sel = queuedMove(s.sel, STATUS_CHOICES.length, k);
  return null;
}

export const statusLines = (s: TaskStatusPick): string[] => [
  t.fg(s.id),
  "",
  ...STATUS_CHOICES.map((c, i) => `${i === s.sel ? "\u203a" : " "} ${i + 1} ${c}${c === s.current ? t.muted("  (now)") : ""}`),
];

export const setTaskStatus = (api: Api, s: TaskStatusPick, status: string): Promise<{ ok: boolean }> =>
  api.post("/api/em/tasks/status", { project: s.project, id: s.id, status });

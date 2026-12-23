// One task of the Tasks tab read in full, and a note added to it, as the phone's task detail does (GET /api/em/tasks/detail,
// POST /api/em/tasks/note). The list row shows only the description; the phase, time, tokens and notes were phone-only.

import { taskFacts } from "../web/src/logic.ts";
import type { TaskDetail } from "../web/src/types/task.ts";
import type { Api } from "./api.ts";
import { inputRows } from "./input-box.ts";
import { clip, wrap } from "./term.ts";
import { t } from "./theme.ts";

/** The server refuses a longer note (emtasks.ts MAX_NOTE), so typing stops there instead of failing on Enter. */
export const NOTE_MAX = 2000;

export interface TaskDetailState {
  project: string;
  id: string;
  task: TaskDetail | null;
  /** The note being typed, or null while reading. */
  note: string | null;
  from: number;
  at?: number;
}

export const startTaskDetail = (project: string, id: string, task: TaskDetail): TaskDetailState => ({ project, id, task, note: null, from: 0 });

export const taskDetailPath = (project: string, id: string): string => `/api/em/tasks/detail?project=${encodeURIComponent(project)}&id=${encodeURIComponent(id)}`;

/** One key while typing a note: "save" and "cancel" are for the caller to act on. */
export function noteKey(s: TaskDetailState, k: string): "save" | "cancel" | "typing" {
  const text = s.note ?? "";
  if (k === "enter") return text.trim() ? "save" : "typing";
  if (k === "esc") return "cancel";
  if (k === "backspace") s.note = [...text].slice(0, -1).join("");
  else if ([...k].length === 1 && k >= " " && [...text].length < NOTE_MAX) s.note = text + k;
  return "typing";
}

export const addNote = (api: Api, s: TaskDetailState, note: string): Promise<{ ok: boolean }> =>
  api.post("/api/em/tasks/note", { project: s.project, id: s.id, note: note.trim() });

/** The facts the board holds, then the notes in full: the notes are why anyone opens a task. */
export function taskDetailLines(task: TaskDetail, w: number): string[] {
  const facts = taskFacts(task);
  const label = Math.max(0, ...facts.map(([k]) => k.length));
  const rows = facts.map(([k, v]) => `  ${t.muted(k.padEnd(label))}  ${t.fg(clip(v, Math.max(8, w - label - 4)))}`);
  const notes = task.notes ? wrap(task.notes, Math.max(8, w - 4)).map((l) => `  ${t.soft(l)}`) : [`  ${t.muted("No notes yet.")}`];
  return [...rows, ...(rows.length ? [""] : []), `  ${t.accent("Notes")}`, ...notes];
}

/** The rows of the note being typed. */
export const noteRows = (note: string, w: number): string[] => inputRows(note, w);

// Opening a project in a new pane from the text client, as the phone's "Open a project" does: the server (POST /api/projects/open)
// starts the window in rex when rex runs, so the new pane is an rx: pane. The phone's own filter and wording are reused.
// `N` also types a list of issues for the chosen project, which the phone's issues button hands to that project's agent (POST /api/projects/note).
// The projects opened lately come first and are marked "recent", in the phone's order (web/src/projectOrder.ts).
// → reads a project's git, panes and sessions, as tapping its row does on the phone (project-detail.ts).

import { filterProjects, mayStillRun, openBlipNote, openFailNote, openHint, openRan } from "../web/src/logic.ts";
import { orderProjects } from "../web/src/projectOrder.ts";
import type { OpenTarget, Project } from "../web/src/types.ts";
import { inputRows } from "./input-box.ts";
import type { Api } from "./api.ts";
import { detailLines, type DetailState } from "./project-detail.ts";
import { PALETTE, paintRow, selectRow, t } from "./theme.ts";
import { windowStart } from "./views.ts";

/** What starts in the new window: a plain shell, or the agent the phone's buttons offer. */
export const STARTS = ["shell", "omp", "claude", "agy"] as const;

/** The server refuses a longer note (agents.ts MAX_LINE_CHARS), so typing stops there instead of failing on Enter. */
export const NOTE_MAX = 4000;

export interface ProjectsState {
  all: Project[];
  opens?: OpenTarget;
  query: string;
  /** Only the projects with a pane open, the phone's "Open now" chip. */
  openOnly: boolean;
  sel: number;
  start: number;
  busy: boolean;
  /** The issue note being typed for the chosen project, or null while listing. */
  note: string | null;
  /** The projects opened or sent a note from this client lately, newest first. */
  recent: string[];
  /** The chosen project's git, panes and sessions while they are shown in place of the list. */
  detail: DetailState | null;
}

export const startProjects = (all: Project[], opens?: OpenTarget, recent: string[] = []): ProjectsState => ({ all, opens, query: "", openOnly: false, sel: 0, start: 0, busy: false, note: null, recent, detail: null });

const openCount = (s: ProjectsState) => s.all.filter((p) => p.open > 0).length;

const ordered = (s: ProjectsState) => orderProjects(filterProjects(s.openOnly ? s.all.filter((p) => p.open > 0) : s.all, s.query), s.recent);

export const shownProjects = (s: ProjectsState): Project[] => ordered(s).map((o) => o.project);

export type ProjectsStep = "open" | "send" | "detail" | "back" | null;

/** Typing filters, ↑↓ choose, → reads the chosen project, Tab cycles what starts, Ctrl-O shows only the projects with a pane open; `N` types an issue note. "open", "send", "detail" and "back" are for the caller to act on. */
export function projectsKey(s: ProjectsState, k: string): ProjectsStep {
  if (s.note !== null) {
    if (k === "enter") return s.note.trim() ? "send" : null;
    if (k === "esc") s.note = null;
    else if (k === "backspace") s.note = [...s.note].slice(0, -1).join("");
    else if ([...k].length === 1 && k >= " " && [...s.note].length < NOTE_MAX) s.note += k;
    return null;
  }
  const last = Math.max(0, shownProjects(s).length - 1);
  if (k === "esc") {
    if (s.query === "") return "back";
    (s.query = ""), (s.sel = 0);
  } else if (k === "enter") return shownProjects(s).length > 0 ? "open" : null;
  else if (k === "up") s.sel = Math.max(0, s.sel - 1);
  else if (k === "down") s.sel = Math.min(last, s.sel + 1);
  else if (k === "right") return shownProjects(s).length > 0 ? "detail" : null;
  else if (k === "tab" || k === "shift-tab") s.start = (k === "tab" ? (s.start + 1) % STARTS.length : (s.start + STARTS.length - 1) % STARTS.length);
  else if (k === "ctrl-o" && (s.openOnly || openCount(s) > 0)) (s.openOnly = !s.openOnly), (s.sel = 0);
  else if (k === "N" && shownProjects(s).length > 0) s.note = "";
  else if (k === "backspace") (s.query = [...s.query].slice(0, -1).join("")), (s.sel = 0);
  else if ([...k].length === 1) (s.query += k), (s.sel = 0);
  return null;
}

export function projectsLines(s: ProjectsState, rows: number, w: number): string[] {
  if (s.detail) return detailLines(s.detail, Date.now(), w).slice(0, rows);
  const ranked = ordered(s);
  const list = ranked.map((o) => o.project);
  const starts = STARTS.map((a, i) => t.pill(a, i === s.start)).join("");
  const box =
    s.note === null
      ? [paintRow(`${t.cyan("/")}${t.fg(s.query)}${t.cyan("▌")}`, w, PALETTE.darkTitanium)]
      : [t.accent(`Issue note for ${list[s.sel]?.name ?? ""}`), ...inputRows(s.note, w)];
  const out = [
    t.accent("Open a project") + (openHint(s.opens) ? t.muted(` · ${openHint(s.opens)}`) : ""),
    `${t.muted("Start:")} ${starts}`,
    ...box,
  ];
  if (s.openOnly || openCount(s) > 0) out.splice(2, 0, `${t.muted("Show:")} ${t.pill(`All · ${s.all.length}`, !s.openOnly)}${t.pill(`Open now · ${openCount(s)}`, s.openOnly)}`);
  if (!list.length) return [...out, t.muted(s.query.trim() || s.openOnly ? "  No project matches." : "  No project folders found.")];
  const room = Math.max(1, rows - out.length);
  for (let i = windowStart(s.sel, list.length, room, 1); i < list.length && out.length < rows; i++) {
    const p = list[i]!;
    const kind = p.git ? t.pink("git") : t.muted("folder");
    const open = p.open > 0 ? t.green(`${p.open} pane${p.open === 1 ? "" : "s"} open`) : "";
    const meta = [ranked[i]!.recent ? t.cyan("recent") : "", kind, open].filter(Boolean).join(t.muted(" · "));
    out.push(selectRow(`${t.fg(p.name)}  ${meta}`, i === s.sel, w));
  }
  return out;
}

/** The note sent to that project's agent, or the message to show when it could not be posted. */
export async function sendNote(api: Pick<Api, "post">, name: string, text: string): Promise<{ paneId: string; sent: boolean; reason?: string } | { note: string }> {
  try {
    return await api.post<{ paneId: string; sent: boolean; reason?: string }>("/api/projects/note", { name, text });
  } catch (err) {
    return { note: (err as Error).message };
  }
}

/** The new pane's id, or the note to show when the open did not come back clean. A reply that never arrived is checked against the live open count, as the phone does, so a retry cannot open a second window. */
export async function openIn(api: Pick<Api, "get" | "post">, p: Pick<Project, "name" | "open">, start: number, wait: (ms: number) => Promise<void> = Bun.sleep): Promise<{ paneId: string } | { note: string; bad: boolean }> {
  const agent = start > 0 ? STARTS[start] : undefined;
  try {
    return await api.post<{ paneId: string }>("/api/projects/open", { name: p.name, ...(agent && { agent }) });
  } catch (err) {
    if (!mayStillRun(err)) return { note: openFailNote((err as Error).message), bad: true };
    const opened = await openRan(p.name, p.open, () => api.get<{ projects: Project[] }>("/api/projects"), wait);
    return { note: openBlipNote(opened), bad: opened !== true };
  }
}

// Opening a project in a new pane from the text client, as the phone's "Open a project" does: the server (POST /api/projects/open)
// starts the window in rex when rex runs, so the new pane is an rx: pane. The phone's own filter and wording are reused.

import { filterProjects, mayStillRun, openBlipNote, openFailNote, openHint, openRan } from "../web/src/logic.ts";
import type { OpenTarget, Project } from "../web/src/types.ts";
import type { Api } from "./api.ts";
import { PALETTE, paintRow, selectRow, t } from "./theme.ts";
import { windowStart } from "./views.ts";

/** What starts in the new window: a plain shell, or the agent the phone's buttons offer. */
export const STARTS = ["shell", "omp", "claude", "agy"] as const;

export interface ProjectsState {
  all: Project[];
  opens?: OpenTarget;
  query: string;
  sel: number;
  start: number;
  busy: boolean;
}

export const startProjects = (all: Project[], opens?: OpenTarget): ProjectsState => ({ all, opens, query: "", sel: 0, start: 0, busy: false });

export const shownProjects = (s: ProjectsState): Project[] => filterProjects(s.all, s.query);

/** Typing filters, ↑↓ choose, Tab cycles what starts; "open" and "back" are for the caller to act on. */
export function projectsKey(s: ProjectsState, k: string): "open" | "back" | null {
  const last = Math.max(0, shownProjects(s).length - 1);
  if (k === "esc") {
    if (s.query === "") return "back";
    (s.query = ""), (s.sel = 0);
  } else if (k === "enter") return shownProjects(s).length > 0 ? "open" : null;
  else if (k === "up") s.sel = Math.max(0, s.sel - 1);
  else if (k === "down") s.sel = Math.min(last, s.sel + 1);
  else if (k === "tab" || k === "shift-tab") s.start = (s.start + (k === "tab" ? 1 : STARTS.length - 1)) % STARTS.length;
  else if (k === "backspace") (s.query = [...s.query].slice(0, -1).join("")), (s.sel = 0);
  else if ([...k].length === 1) (s.query += k), (s.sel = 0);
  return null;
}

export function projectsLines(s: ProjectsState, rows: number, w: number): string[] {
  const list = shownProjects(s);
  const starts = STARTS.map((a, i) => t.pill(a, i === s.start)).join("");
  const out = [
    t.accent("Open a project") + (openHint(s.opens) ? t.muted(` · ${openHint(s.opens)}`) : ""),
    `${t.muted("Start:")} ${starts}`,
    paintRow(`${t.cyan("/")}${t.fg(s.query)}${t.cyan("▌")}`, w, PALETTE.darkTitanium),
  ];
  if (!list.length) return [...out, t.muted(s.query.trim() ? "  No project matches." : "  No project folders found.")];
  const room = Math.max(1, rows - out.length);
  for (let i = windowStart(s.sel, list.length, room, 1); i < list.length && out.length < rows; i++) {
    const p = list[i]!;
    const kind = p.git ? t.pink("git") : t.muted("folder");
    const open = p.open > 0 ? t.green(`${p.open} pane${p.open === 1 ? "" : "s"} open`) : "";
    const meta = [kind, open].filter(Boolean).join(t.muted(" · "));
    out.push(selectRow(`${t.fg(p.name)}  ${meta}`, i === s.sel, w));
  }
  return out;
}

/** The new pane's id, or the note to show when the open did not come back clean. A reply that never arrived is checked against the live open count, as the phone does, so a retry cannot open a second window. */
export async function openIn(api: Pick<Api, "get" | "post">, p: Project, start: number, wait: (ms: number) => Promise<void> = Bun.sleep): Promise<{ paneId: string } | { note: string; bad: boolean }> {
  const agent = start > 0 ? STARTS[start] : undefined;
  try {
    return await api.post<{ paneId: string }>("/api/projects/open", { name: p.name, ...(agent && { agent }) });
  } catch (err) {
    if (!mayStillRun(err)) return { note: openFailNote((err as Error).message), bad: true };
    const opened = await openRan(p.name, p.open, () => api.get<{ projects: Project[] }>("/api/projects"), wait);
    return { note: openBlipNote(opened), bad: opened !== true };
  }
}

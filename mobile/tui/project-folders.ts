// The phone's *Project folders* (routine boxes on the Inbox) in the text client: the folders `em` reads routines from
// (`/api/routines/projects`). A folder listed here shows its `.em/routines` on the Inbox and is run by the timer; the folders of
// open terminals are offered so none has to be typed. Adding and removing are one request each, as on the phone, with no question.

import { projectName } from "../web/src/routineLogic.ts";
import type { Api } from "./api.ts";
import { selectRow, t } from "./theme.ts";
import { windowStart } from "./views.ts";

export const FOLDERS_PATH = "/api/routines/projects";

export interface Folders {
  /** The folder `em` runs in: always read, so it is not on the list and cannot be taken off. */
  current: string;
  projects: string[];
  candidates: string[];
}

export interface FoldersState extends Folders {
  sel: number;
  /** A folder path being typed, or null. */
  typed: string | null;
}

export type FoldersStep = "back" | "reload" | { add: string } | { remove: string } | { bad: string } | null;

export const startFolders = (f: Folders): FoldersState => ({ ...f, sel: 0, typed: null });

/** The listed folders first, then the offered ones: the rows the cursor can stand on. */
const rows = (s: Folders): Array<{ folder: string; listed: boolean }> => [
  ...s.projects.map((folder) => ({ folder, listed: true })),
  ...s.candidates.map((folder) => ({ folder, listed: false })),
];

/** Keeps the cursor on a row after the lists changed under it. */
export function setFolders(s: FoldersState, f: Folders): void {
  Object.assign(s, f);
  s.sel = Math.min(s.sel, Math.max(0, rows(s).length - 1));
}

/** ↑↓ choose; the step is for the caller to send. */
export function foldersKey(s: FoldersState, k: string): FoldersStep {
  if (s.typed !== null) {
    if (k === "esc") s.typed = null;
    else if (k === "enter") {
      const folder = s.typed.trim();
      if (!folder.startsWith("/")) return { bad: "Name the project folder as a full path, such as /home/you/code/shop." };
      return { add: folder }; // typed stays until the server takes it, so a refused path can be corrected
    } else if (k === "backspace") s.typed = [...s.typed].slice(0, -1).join("");
    else if ([...k].length === 1) s.typed += k;
    return null;
  }
  const all = rows(s);
  const at = all[s.sel];
  if (k === "q" || k === "esc") return "back";
  if (k === "r") return "reload";
  if (k === "n") s.typed = "";
  else if (k === "up" || k === "k") s.sel = Math.max(0, s.sel - 1);
  else if (k === "down" || k === "j") s.sel = Math.min(Math.max(0, all.length - 1), s.sel + 1);
  else if (k === "enter" && at && !at.listed) return { add: at.folder };
  else if ((k === "x" || k === "delete") && at?.listed) return { remove: at.folder };
  return null;
}

/** Sends the step and returns the lists as the server now has them. */
export async function changeFolders(api: Api, step: { add: string } | { remove: string }): Promise<Folders> {
  if ("add" in step) await api.post(FOLDERS_PATH, { folder: step.add });
  else await api.del(`${FOLDERS_PATH}?folder=${encodeURIComponent(step.remove)}`);
  return readFolders(api);
}

export const readFolders = (api: Api): Promise<Folders> => api.get<Folders>(FOLDERS_PATH);

export function foldersLines(s: FoldersState, body: number, w: number): string[] {
  const head = [
    `  ${t.accent("Project folders")}  ${t.muted(`${s.projects.length + 1} read for routines`)}`,
    t.muted("  A routine in a folder's .em/routines runs its commands there."),
    `  ${t.soft(projectName(s.current))} ${t.muted(`· ${s.current} · always read (the folder em runs in)`)}`,
  ];
  const typing = s.typed !== null ? ["", `  ${t.muted("Folder ›")} ${s.typed}▏`] : [];
  const all = rows(s);
  const room = Math.max(1, body - head.length - typing.length);
  const first = windowStart(s.sel, all.length, room, 1);
  const list = all.slice(first, first + room).map((r, i) => {
    const on = first + i === s.sel;
    const text = r.listed ? `${t.fg(projectName(r.folder))} ${t.muted(`· ${r.folder}`)}` : `${t.muted("open in a terminal:")} ${t.soft(r.folder)}`;
    return selectRow(`  ${text}`, on, w);
  });
  return [...head, ...list, ...(all.length ? [] : [t.muted("  No other folder is listed and no open terminal is in one. n types a folder.")]), ...typing];
}

export const foldersHint = (s: FoldersState): string => {
  if (s.typed !== null) return "Enter add the folder · Esc cancel";
  const at = rows(s)[s.sel];
  return `↑↓ choose · ${at ? (at.listed ? "x stop reading it · " : "Enter add it · ") : ""}n type a folder · r read again · q back`;
};

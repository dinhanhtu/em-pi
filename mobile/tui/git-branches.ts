// A pane's local branches in the text client: the list the phone's branch picker shows, the switch it asks about first, and the
// new branch it creates from a typed name. The names are checked by the server, which answers with the reason in words.

import type { GitBranch } from "../web/src/types/git.ts";
import { moveGitSel } from "./git-diff.ts";
import { PALETTE, paintRow, selectRow, t } from "./theme.ts";
import { clip } from "./term.ts";
import { windowStart } from "./views.ts";

export interface BranchesState {
  branches: GitBranch[];
  sel: number;
  /** A new branch's name while it is being typed; null when the list has the keys. */
  name: string | null;
}

const NAME_MAX = 100;

export const branchesPath = (id: string): string => `/api/panes/${encodeURIComponent(id)}/git/branches`;
export const gitActionPath = (id: string): string => `/api/panes/${encodeURIComponent(id)}/git`;

/** The cursor starts on the branch the pane is on, so Enter on it is the "already here" case and ↓ is the first other one. */
export const startBranches = (branches: GitBranch[], keep?: GitBranch[], sel = 0): BranchesState => {
  const was = keep?.[sel]?.name;
  const at = was ? branches.findIndex((b) => b.name === was) : -1;
  return { branches, sel: at >= 0 ? at : Math.min(sel, Math.max(0, branches.length - 1)), name: null };
};

/** One key on the list. "switch" and "create" are for the caller to confirm or send; "reload" reads the list again. */
export function branchesKey(s: BranchesState, k: string, page = 5): "back" | "switch" | "create" | "reload" | "cancel" | "typing" | null {
  if (s.name !== null) {
    if (k === "esc") return "cancel";
    if (k === "enter") return s.name.trim() ? "create" : "typing";
    if (k === "backspace") s.name = [...s.name].slice(0, -1).join("");
    else if ([...k].length === 1 && k > " " && [...s.name].length < NAME_MAX) s.name += k; // a branch name has no spaces
    return "typing";
  }
  if (k === "q" || k === "esc") return "back";
  if (k === "r") return "reload";
  if (k === "n") return "create";
  if (k === "enter") return s.branches[s.sel] && !s.branches[s.sel]!.current ? "switch" : null;
  const to = moveGitSel(s.sel, s.branches.length, k, page);
  if (to !== null) s.sel = to;
  return null;
}

/** The question the phone asks before a switch: it rewrites the files an agent in the project is working on. */
export const switchQuestion = (name: string): string => `Switch to ${name}? An agent working in this project will see its files change. (y/n)`;

export const branchesHead = (title: string, s: BranchesState, w: number): string =>
  paintRow(`${t.blue("▎")} ${t.bold(title)} ${t.muted(`· branches · ${s.branches.length}`)}`, w, PALETTE.brushedTitanium);

export function branchLines(s: BranchesState, rows: number, w: number): string[] {
  if (!s.branches.length) return [t.muted("  No local branches.")];
  const first = windowStart(s.sel, s.branches.length, rows, 1);
  return s.branches.slice(first, first + rows).map((b, n) => {
    const text = `${b.current ? t.green("● ") : "  "}${t.fg(clip(b.name, Math.max(8, w - 4)))}${b.upstream ? `  ${t.muted(clip(b.upstream, Math.max(8, w / 2)))}` : ""}`;
    return selectRow(text, first + n === s.sel, w);
  });
}

export const branchesHint = (s: BranchesState): string =>
  s.name !== null ? "Enter create and switch · Esc cancel" : `↑↓ choose · ${s.branches[s.sel] && !s.branches[s.sel]!.current ? "Enter switch · " : ""}n new branch · r read again · q back`;

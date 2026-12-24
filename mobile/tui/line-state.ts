// The message box editor's state and the edits every mode shares.

import type { Find } from "./line-motion.ts";
import type { Rep } from "./line-repeat.ts";

/** Window (ms) in which pressing `k` right after `j` exits insert mode. */
export const JK_WINDOW_MS = 400;

export type VimMode = "insert" | "normal" | "visual" | "replace";
export type Op = "d" | "c" | "y";

export interface Edit {
  cur: number;
  mode: VimMode;
  anchor: number;
  count: string;
  opn: number;
  op: Op | null;
  pend: string | null;
  reg: string;
  find: Find | null;
  undo: { t: string; cur: number }[];
  redo: { t: string; cur: number }[];
  /** An insert is one undo step: it is open once its first change took the snapshot. */
  run: boolean;
  orig: string[];
  rstart: number;
  /** For `.`: the keys and counts of the command being typed, the last change, and a change still inserting text. */
  cmd: string[];
  cpre: string;
  cpost: string;
  last: Rep | null;
  rec: Rep | null;
  /** When a j was last typed in insert mode (0: the last key was no j); a k within JK_WINDOW_MS leaves insert. */
  jAt: number;
}

/** `out`: the key ended the box, by sending `text` or by leaving it; `yanked`: what a copy took, for the clipboard. */
export interface Step {
  text: string;
  out?: "send" | "leave";
  yanked?: string;
}

export const newEdit = (text: string, reg = ""): Edit => ({
  cur: [...text].length, mode: "insert", anchor: 0, count: "", opn: 1, op: null, pend: null, reg, find: null, undo: [], redo: [], run: false, orig: [], rstart: 0, cmd: [], cpre: "", cpost: "", last: null, rec: null, jAt: 0,
});

export const reset = (ed: Edit): void => {
  ed.count = "";
  ed.opn = 1;
  ed.op = null;
  ed.pend = null;
};

export const snap = (ed: Edit, cs: string[]): void => {
  ed.undo.push({ t: cs.join(""), cur: ed.cur });
  if (ed.undo.length > 100) ed.undo.shift();
  ed.redo = [];
};

export const restore = (ed: Edit, cs: string[], from: Edit["undo"], to: Edit["undo"]): void => {
  const s = from.pop();
  if (!s) return;
  to.push({ t: cs.join(""), cur: ed.cur });
  cs.splice(0, cs.length, ...s.t);
  ed.cur = s.cur;
};



/** Takes `[a, b)` out: `y` only copies, `d` removes, `c` removes and goes on typing there. */
export function apply(ed: Edit, cs: string[], a: number, b: number, op: Op, step: Step): void {
  const end = Math.min(b, cs.length);
  const cut = cs.slice(a, end).join("");
  if (cut) ed.reg = cut;
  ed.cur = a;
  ed.mode = "normal";
  if (op === "y") {
    if (cut) step.yanked = cut;
    return;
  }
  snap(ed, cs);
  cs.splice(a, Math.max(0, end - a));
  if (op === "c") {
    ed.mode = "insert";
    ed.run = true;
  }
}

export const swapCase = (c: string): string => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase());

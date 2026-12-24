// What `.` needs from the message box editor: the keys of the last change, kept apart from its counts so `3.` can swap them.

import type { Edit } from "./line-state.ts";

/** `keys` without count digits; `n` the count it ran with (0: none); `vis` the length of the selection it ran on (0: none). */
export interface Rep {
  keys: string[];
  n: number;
  vis: number;
}

/** A key of a normal-mode command being typed. A digit that is no find or replace target is a count: before the operator or after it. */
export function noteKey(ed: Edit, k: string): void {
  const digit = !ed.pend && (/^[1-9]$/.test(k) || (k === "0" && (ed.op ? ed.cpost : ed.cpre)));
  if (!digit) ed.cmd.push(k);
  else if (ed.op) ed.cpost += k;
  else ed.cpre += k;
}

export function forget(ed: Edit): void {
  ed.cmd = [];
  ed.cpre = ed.cpost = "";
}

/** A command finished: a change is kept for `.` (still typing text: in `rec` until Esc), anything else is dropped. */
export function noteDone(ed: Edit, changed: boolean, vis = 0): void {
  const n = ed.cpre || ed.cpost ? (Number(ed.cpre) || 1) * (Number(ed.cpost) || 1) : 0;
  if (changed) ed[ed.mode === "normal" ? "last" : "rec"] = { keys: [...ed.cmd], n, vis };
  forget(ed);
}

/** The keys that run `rep` again; `count` (from `3.`) replaces its own. Text typed by `i a I A` is typed `count` times, as vim does. */
export function repeatKeys(rep: Rep, count: number): string[] {
  const c = count || rep.n;
  if (rep.vis) return rep.keys;
  if (c > 1 && "iaIA".includes(rep.keys[0]!) && rep.keys.length > 1) {
    const typed = rep.keys.slice(1, -1);
    return [rep.keys[0]!, ...Array.from({ length: c }, () => typed).flat(), "esc"];
  }
  return [...(c ? String(c).split("") : []), ...rep.keys];
}

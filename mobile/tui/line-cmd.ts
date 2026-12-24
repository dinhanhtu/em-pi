// The message box editor's normal and visual mode: counts, operators with motions and text objects, and the single commands.

import { findMove, motion, wordObject, type Hit } from "./line-motion.ts";
import { apply, reset, restore, snap, swapCase, type Edit, type Step } from "./line-state.ts";

export function cmdKey(ed: Edit, cs: string[], k: string, step: Step): void {
  const vis = ed.mode === "visual";
  const len = cs.length;
  const n = ed.opn * (Number(ed.count) || 1);
  if (ed.pend) {
    const p = ed.pend;
    ed.pend = null;
    if ([...k].length === 1) pending(ed, cs, p, k, n, step);
    return reset(ed);
  }
  if (k === "esc") {
    if (vis) ed.mode = "normal";
    else if (!ed.op && !ed.count && !cs.length) step.out = "leave"; // a stray Esc must not throw a typed message away
    return reset(ed);
  }
  if (/^[1-9]$/.test(k) || (k === "0" && ed.count)) return void (ed.count += k);
  const sel: [number, number] = [Math.min(ed.anchor, ed.cur), Math.max(ed.anchor, ed.cur) + 1];
  if (k === "d" || k === "c" || k === "y") {
    if (vis) apply(ed, cs, sel[0], sel[1], k, step);
    else if (ed.op === k) apply(ed, cs, 0, len, k, step);
    else if (!ed.op) return void ((ed.op = k), (ed.opn = n), (ed.count = ""));
    return reset(ed);
  }
  if ((ed.op || vis) && (k === "i" || k === "a")) return void (ed.pend = k);
  if (k === "r" || k === "f" || k === "F" || k === "t" || k === "T") return void (ed.pend = vis && k === "r" ? null : k);
  if (k === ";" || k === ",") {
    const f = ed.find && (k === ";" ? ed.find : { k: ({ f: "F", F: "f", t: "T", T: "t" } as const)[ed.find.k], c: ed.find.c });
    return go(ed, cs, f ? findMove(cs, ed.cur, f, n, true) : null, step);
  }
  const key = ed.op === "c" && (k === "w" || k === "W") && !/\s/.test(cs[ed.cur] ?? " ") ? (k === "w" ? "e" : "E") : k; // cw changes up to the word's end
  const hit = motion(cs, ed.cur, key, n, ed.op !== null);
  if (hit) return go(ed, cs, hit, step);
  if (ed.op) return reset(ed);
  if (vis) visualKey(ed, cs, k, sel, step);
  else normalKey(ed, cs, k, n, step);
  reset(ed);
}

/** A motion's landing: the cursor moves, or an operator waiting for it takes the text it crossed. */
function go(ed: Edit, cs: string[], hit: Hit | null, step: Step): void {
  if (hit && ed.op) apply(ed, cs, Math.min(ed.cur, hit.to), Math.max(ed.cur, hit.to) + (hit.inc ? 1 : 0), ed.op, step);
  else if (hit) ed.cur = hit.to;
  reset(ed);
}

function pending(ed: Edit, cs: string[], p: string, k: string, n: number, step: Step): void {
  if (p === "f" || p === "F" || p === "t" || p === "T") {
    ed.find = { k: p, c: k };
    return go(ed, cs, findMove(cs, ed.cur, ed.find, n, false), step);
  }
  if (p === "r") {
    if (ed.cur + n > cs.length) return;
    snap(ed, cs);
    for (let i = 0; i < n; i++) cs[ed.cur + i] = k;
    ed.cur += n - 1;
    return;
  }
  if (k !== "w" && k !== "W") return;
  const [a, b] = wordObject(cs, ed.cur, p === "a", k === "W");
  if (ed.mode === "visual") (ed.anchor = a), (ed.cur = b - 1);
  else if (ed.op) apply(ed, cs, a, b, ed.op, step);
}

function normalKey(ed: Edit, cs: string[], k: string, n: number, step: Step): void {
  const len = cs.length;
  const into = (cur: number): void => {
    ed.mode = "insert";
    ed.cur = cur;
    ed.run = false;
  };
  if (k === "x" || k === "delete") apply(ed, cs, ed.cur, ed.cur + n, "d", step);
  else if (k === "X") apply(ed, cs, Math.max(0, ed.cur - n), ed.cur, "d", step);
  else if (k === "D") apply(ed, cs, ed.cur, len, "d", step);
  else if (k === "C") apply(ed, cs, ed.cur, len, "c", step);
  else if (k === "s") apply(ed, cs, ed.cur, ed.cur + n, "c", step);
  else if (k === "S") apply(ed, cs, 0, len, "c", step);
  else if (k === "Y") apply(ed, cs, 0, len, "y", step);
  else if (k === "i") into(ed.cur);
  else if (k === "a") into(Math.min(len, ed.cur + 1));
  else if (k === "I") into(Math.max(0, cs.findIndex((c) => !/\s/.test(c))));
  else if (k === "A") into(len);
  else if (k === "R") {
    ed.mode = "replace";
    ed.orig = cs.slice();
    ed.rstart = ed.cur;
    ed.run = false;
  } else if ((k === "p" || k === "P") && ed.reg) {
    snap(ed, cs);
    const at = k === "p" && len ? ed.cur + 1 : ed.cur;
    const put = [...ed.reg.repeat(n)];
    cs.splice(at, 0, ...put);
    ed.cur = at + put.length - 1;
  } else if (k === "~") {
    snap(ed, cs);
    for (let i = ed.cur; i < Math.min(len, ed.cur + n); i++) cs[i] = swapCase(cs[i]!);
    ed.cur += n;
  } else if (k === "u") restore(ed, cs, ed.undo, ed.redo);
  else if (k === "ctrl-r") restore(ed, cs, ed.redo, ed.undo);
  else if (k === "v") (ed.mode = "visual"), (ed.anchor = ed.cur);
  else if (k === "V") (ed.mode = "visual"), (ed.anchor = 0), (ed.cur = Math.max(0, len - 1));
}

function visualKey(ed: Edit, cs: string[], k: string, [a, b]: [number, number], step: Step): void {
  if (k === "v" || k === "V") ed.mode = "normal";
  else if (k === "o") [ed.anchor, ed.cur] = [ed.cur, ed.anchor];
  else if (k === "x" || k === "delete") apply(ed, cs, a, b, "d", step);
  else if (k === "s") apply(ed, cs, a, b, "c", step);
  else if (k === "p" || k === "P") {
    const old = cs.slice(a, b).join("");
    const put = [...ed.reg];
    snap(ed, cs);
    cs.splice(a, b - a, ...put);
    if (old) ed.reg = old;
    ed.mode = "normal";
    ed.cur = a + Math.max(0, put.length - 1);
  } else if (k === "~" || k === "u" || k === "U") {
    snap(ed, cs);
    for (let i = a; i < Math.min(b, cs.length); i++) cs[i] = k === "~" ? swapCase(cs[i]!) : k === "u" ? cs[i]!.toLowerCase() : cs[i]!.toUpperCase();
    ed.cur = a;
    ed.mode = "normal";
  }
}

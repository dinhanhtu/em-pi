// The message box's editor: arrow keys and a vim-style normal, visual and replace mode on one line of text. Pure: the caller
// keeps the text and hands it in with each key, so a box that is cancelled or sent leaves nothing behind.

import { cmdKey } from "./line-cmd.ts";
import { macroKey } from "./line-macro.ts";
import { motion } from "./line-motion.ts";
import { forget, noteDone, noteKey, repeatKeys } from "./line-repeat.ts";
import { JK_WINDOW_MS, reset, snap, type Edit, type Step } from "./line-state.ts";

export { newMacros, type Macros } from "./line-macro.ts";
export { newEdit, type Edit, type Step, type VimMode } from "./line-state.ts";

/** The text after `k`, with the cursor and mode in `ed` moved. `replay`: the key is `.` running the last change again; `macro`: one that `@` plays. */
export function editKey(ed: Edit, text: string, k: string, o: { quickJ?: boolean; pasted?: boolean; replay?: boolean; macro?: boolean } = {}): Step {
  if (k === "enter") return { text, out: "send" };
  if (!o.pasted && !o.replay && !o.macro) {
    const m = macroKey(ed, k);
    if (m === "eaten") return { text };
    if (m) {
      let step: Step = { text };
      for (let i = 0; i < m.n; i++)
        for (const key of m.keys) {
          const s = editKey(ed, step.text, key, { macro: true });
          step = { text: s.text, yanked: s.yanked ?? step.yanked }; // a macro never sends the box or leaves it
        }
      return step;
    }
  }
  const cs = [...text];
  let step: Step = { text };
  const typing = ed.mode === "insert" || ed.mode === "replace";
  if (typing) {
    const jk = typeKey(ed, cs, k, step, o.quickJ ?? (!o.replay && !o.macro && Date.now() - ed.jAt <= JK_WINDOW_MS)); // a jk in a macro was recorded as Esc
    ed.jAt = k === "j" && ed.mode === "insert" ? Date.now() : 0;
    if (jk && ed.mrec && !o.macro && !o.replay) ed.mrec.keys.splice(-2, 2, "esc"); // so a jk typed slowly as text stays text when played
    if (ed.rec && !o.replay) {
      if (ed.mode === "normal") (ed.last = { ...ed.rec, keys: [...ed.rec.keys.slice(0, jk ? -1 : undefined), "esc"] }), (ed.rec = null); // the j of a jk was never meant as text
      else ed.rec.keys.push(k);
    }
  } else if (o.pasted && ed.mode === "normal" && !ed.op && !ed.pend && [...k].length === 1) {
    ed.mode = "insert"; // pasted text is text, not a run of commands
    ed.cur = Math.min(cs.length, ed.cur + 1);
    typeKey(ed, cs, k, step, false);
  } else if (k === "." && ed.mode === "normal" && !ed.op && !ed.pend) {
    const count = Number(ed.count) || 0;
    reset(ed);
    forget(ed);
    const rep = ed.last;
    if (rep?.vis) select(ed, cs.length, rep.vis);
    for (const key of rep ? repeatKeys(rep, count) : []) {
      const s = editKey(ed, step.text, key, { replay: true });
      step = { text: s.text, yanked: s.yanked ?? step.yanked }; // a replayed change never ends the box
    }
    return step;
  } else {
    const wasVisual = ed.mode === "visual";
    const vis = Math.abs(ed.anchor - ed.cur) + 1;
    if (!wasVisual && !o.replay) noteKey(ed, k);
    cmdKey(ed, cs, k, step);
    if (!o.replay) {
      const changed = cs.join("") !== text || ed.mode === "insert" || ed.mode === "replace";
      if (wasVisual) {
        if (ed.mode !== "visual") (ed.cmd = [k]), noteDone(ed, changed, vis);
      } else if (ed.mode === "visual") forget(ed);
      else if (!ed.op && !ed.pend && !ed.count) noteDone(ed, changed && k !== "u" && k !== "ctrl-r");
    }
  }
  const max = ed.mode === "insert" || ed.mode === "replace" ? cs.length : Math.max(0, cs.length - 1);
  ed.cur = Math.min(Math.max(0, ed.cur), max);
  step.text = cs.join("");
  return step;
}

/** The selection `.` repeats a visual change on: `n` characters from the cursor. */
function select(ed: Edit, len: number, n: number): void {
  if (!len) return;
  ed.mode = "visual";
  ed.anchor = ed.cur;
  ed.cur = Math.min(len - 1, ed.cur + n - 1);
}

/** Returns "jk" when the key was the second of a quick jk. */
function typeKey(ed: Edit, cs: string[], k: string, step: Step, quickJ: boolean): "jk" | undefined {
  const change = (): void => {
    if (ed.run) return;
    snap(ed, cs);
    ed.run = true;
  };
  const jk = k === "k" && quickJ && ed.mode === "insert" && cs[ed.cur - 1] === "j";
  if (k === "esc" || jk) {
    if (jk) cs.splice(--ed.cur, 1);
    if (!cs.length) return void (step.out = "leave");
    ed.mode = "normal";
    ed.run = false;
    ed.cur--;
    return jk ? "jk" : undefined;
  }
  const move = (to: number): void => {
    ed.cur = to;
    ed.run = false;
  };
  if (k === "left" || k === "ctrl-b") move(ed.cur - 1);
  else if (k === "right" || k === "ctrl-f") move(ed.cur + 1);
  else if (k === "home" || k === "ctrl-a") move(0);
  else if (k === "end" || k === "ctrl-e") move(cs.length);
  else if (k === "ctrl-left") move(motion(cs, ed.cur, "b", 1, true)!.to);
  else if (k === "ctrl-right") move(motion(cs, ed.cur, "w", 1, true)!.to);
  else if (k === "backspace") {
    if (ed.mode === "replace") {
      if (ed.cur <= ed.rstart) return;
      change();
      ed.cur--;
      if (ed.cur < ed.orig.length) cs[ed.cur] = ed.orig[ed.cur]!;
      else cs.splice(ed.cur, 1);
    } else if (ed.cur > 0) {
      change();
      cs.splice(--ed.cur, 1);
    }
  } else if (k === "delete" && ed.cur < cs.length) {
    change();
    cs.splice(ed.cur, 1);
  } else if (k === "ctrl-w" && ed.cur > 0) {
    change();
    const to = motion(cs, ed.cur, "B", 1, true)!.to;
    cs.splice(to, ed.cur - to);
    ed.cur = to;
  } else if (k === "ctrl-u" && ed.cur > 0) {
    change();
    cs.splice(0, ed.cur);
    ed.cur = 0;
  } else if ([...k].length === 1) {
    change();
    if (ed.mode === "replace" && ed.cur < cs.length) cs[ed.cur] = k;
    else cs.splice(ed.cur, 0, k);
    ed.cur++;
  }
}

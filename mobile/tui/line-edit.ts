// The message box's editor: arrow keys and a vim-style normal, visual and replace mode on one line of text. Pure: the caller
// keeps the text and hands it in with each key, so a box that is cancelled or sent leaves nothing behind.

import { cmdKey } from "./line-cmd.ts";
import { motion } from "./line-motion.ts";
import { JK_WINDOW_MS, reset, snap, type Edit, type Step } from "./line-state.ts";

export { newEdit, type Edit, type Step, type VimMode } from "./line-state.ts";

/** The text after `k`, with the cursor and mode in `ed` moved. `replay`: the key is `.` running the last change again. */
export function editKey(ed: Edit, text: string, k: string, o: { quickJ?: boolean; pasted?: boolean; replay?: boolean } = {}): Step {
  if (k === "enter") return { text, out: "send" };
  const cs = [...text];
  let step: Step = { text };
  const typing = ed.mode === "insert" || ed.mode === "replace";
  if (typing) {
    const jk = typeKey(ed, cs, k, step, o.quickJ ?? Date.now() - ed.jAt <= JK_WINDOW_MS);
    ed.jAt = k === "j" && ed.mode === "insert" ? Date.now() : 0;
    if (ed.rec && !o.replay) {
      if (ed.mode === "normal") (ed.last = [...ed.rec.slice(0, jk ? -1 : undefined), "esc"]), (ed.rec = null); // the j of a jk was never meant as text
      else ed.rec.push(k);
    }
  } else if (o.pasted && ed.mode === "normal" && !ed.op && !ed.pend && [...k].length === 1) {
    ed.mode = "insert"; // pasted text is text, not a run of commands
    ed.cur = Math.min(cs.length, ed.cur + 1);
    typeKey(ed, cs, k, step, false);
  } else if (k === "." && ed.mode === "normal" && !ed.op && !ed.pend) {
    reset(ed);
    for (const key of ed.last) {
      const s = editKey(ed, step.text, key, { replay: true });
      step = { text: s.text, yanked: s.yanked ?? step.yanked }; // a replayed change never ends the box
    }
    return step;
  } else {
    const wasVisual = ed.mode === "visual";
    if (!wasVisual && !o.replay) ed.cmd.push(k);
    cmdKey(ed, cs, k, step);
    if (wasVisual || ed.mode === "visual") ed.cmd = [];
    else if (!o.replay && !ed.op && !ed.pend && !ed.count) {
      const changed = cs.join("") !== text || ed.mode === "insert" || ed.mode === "replace";
      if (changed && k !== "u" && k !== "ctrl-r") ed[ed.mode === "normal" ? "last" : "rec"] = [...ed.cmd];
      ed.cmd = [];
    }
  }
  const max = ed.mode === "insert" || ed.mode === "replace" ? cs.length : Math.max(0, cs.length - 1);
  ed.cur = Math.min(Math.max(0, ed.cur), max);
  step.text = cs.join("");
  return step;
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

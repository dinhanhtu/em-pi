// The message box as rows with its cursor and selection drawn in, and the hint for the editor's mode.

import { MAX_ROWS } from "./input-box.ts";
import type { Edit } from "./line-state.ts";
import { t } from "./theme.ts";

/** Row `[start, end)` ranges of `cs` in `room` columns: breaks fall after a blank when a word would be cut, so offsets stay exact. */
function rowSpans(cs: string[], room: number): [number, number][] {
  const out: [number, number][] = [];
  for (let s = 0; ; ) {
    let e = Math.min(cs.length, s + room);
    if (e < cs.length && cs[e] !== " ") {
      const blank = cs.lastIndexOf(" ", e - 1);
      if (blank > s) e = blank + 1;
    }
    out.push([s, e]);
    if (e >= cs.length) break;
    s = e;
  }
  const [s, e] = out[out.length - 1]!;
  if (e - s >= room) out.push([cs.length, cs.length]); // the cursor after the last character needs a cell of its own
  return out;
}

/** The rows of what is being typed, painted: `›` on the first, the cursor as a block (an underline while inserting), a visual selection reversed. */
export function editRows(text: string, ed: Edit, w: number): string[] {
  const cs = [...text];
  const spans = rowSpans(cs, Math.max(8, w - 3));
  const cursorRow = Math.max(0, spans.findIndex(([s, e], i) => ed.cur >= s && (ed.cur < e || i === spans.length - 1)));
  const first = Math.min(Math.max(0, cursorRow - (MAX_ROWS - 1)), Math.max(0, spans.length - MAX_ROWS));
  const [a, b] = ed.mode === "visual" ? [Math.min(ed.anchor, ed.cur), Math.max(ed.anchor, ed.cur)] : [1, 0];
  const typing = ed.mode === "insert" || ed.mode === "replace";
  return spans.slice(first, first + MAX_ROWS).map(([s, e], i) => {
    const cells: string[] = [];
    for (let at = s; at <= e; at++) {
      if (at === e && !(at === ed.cur && at === cs.length)) break; // only the very end of the text has a cell past its last character
      const ch = cs[at] ?? " ";
      if (at === ed.cur) cells.push(typing ? `\x1b[4m${ch}\x1b[24m` : `\x1b[7m${ch}\x1b[27m`);
      else cells.push(at >= a && at <= b ? `\x1b[7m${ch}\x1b[27m` : ch);
    }
    return `${t.cyan(first + i === 0 ? "›" : i === 0 ? "…" : " ")} ${t.fg(cells.join(""))}`;
  });
}

/** What the keys mean now, led by the mode. */
export function editHint(ed: Edit): string {
  return (ed.mrec ? `RECORDING @${ed.mrec.name} (q stops) · ` : "") + modeHint(ed);
}

function modeHint(ed: Edit): string {
  if (ed.mode === "visual") return "VISUAL · h l w b e move · y copy · d cut · c change · p paste · Enter send · Esc back";
  if (ed.mode === "replace") return "REPLACE · type over the text · Backspace undo · Enter send · Esc normal";
  if (ed.mode === "normal") return "NORMAL · i a I A insert · ←→ h l w b e 0 $ move · x d c y p edit · r R replace · v select · u undo · Enter send · Esc leave when empty";
  return "INSERT · Enter send · Esc/jk normal · ←→ Home End move · ^T reword · ^G check";
}

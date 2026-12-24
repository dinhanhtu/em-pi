import { editKey, newEdit, type Macros } from "../tui/line-edit.ts";

const NAMED = new Set(["esc", "left", "right", "home", "end", "delete", "backspace", "enter", "ctrl-w", "ctrl-r", "ctrl-left", "ctrl-right"]);
const keysOf = (s: string): string[] => s.split(" ").map((t) => (t === "<sp>" ? " " : NAMED.has(t.toLowerCase()) ? t.toLowerCase() : t));

/** Keys typed into a box that held `text`, the way the app feeds them. */
export function run(seq: string, text = "", reg = "", macros?: Macros) {
  const ed = newEdit(text, reg, macros);
  let t = text;
  const yanked: string[] = [];
  let out: string | undefined;
  for (const k of keysOf(seq)) {
    const s = editKey(ed, t, k);
    t = s.text;
    out = s.out ?? out;
    if (s.yanked) yanked.push(s.yanked);
  }
  return { t, ed, yanked, out };
}
export const typed = (word: string): string => word.split("").join(" ");


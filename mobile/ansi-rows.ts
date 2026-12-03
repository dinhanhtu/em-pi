// Edits to a row of coloured terminal text taken from tmux's capture of nvim: cropping it to a window's columns (a
// split or a float is only part of a tmux row) and dropping nvim's own default colours.

const SEQ = /^\x1b\[[0-9;:?]*[A-Za-z]/;

/** Columns a character takes on screen: 0 for combining marks, 2 for wide (CJK, emoji), else 1. */
export function charWidth(cp: number): number {
  if ((cp >= 0x300 && cp <= 0x36f) || (cp >= 0x200b && cp <= 0x200f) || (cp >= 0xfe00 && cp <= 0xfe0f)) return 0;
  if (
    (cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0xa4cf) || (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xfe30 && cp <= 0xfe6f) || (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) || (cp >= 0x1f300 && cp <= 0x1f64f) || (cp >= 0x1f900 && cp <= 0x1f9ff) ||
    (cp >= 0x20000 && cp <= 0x3fffd)
  ) return 2;
  return 1;
}

/**
 * The characters in screen columns [start, start + width) of `line`. Every colour code before the range is kept, so the
 * text keeps its colours; the result ends with a reset. A wide character cut in half is replaced by a space.
 */
export function cropColumns(line: string, start: number, width: number): string {
  const end = start + width;
  let out = "";
  let col = 0;
  for (let i = 0; i < line.length; ) {
    if (line[i] === "\x1b") {
      const m = SEQ.exec(line.slice(i, i + 32));
      if (m) {
        if (col < end) out += m[0];
        i += m[0].length;
        continue;
      }
    }
    const cp = line.codePointAt(i)!;
    const ch = String.fromCodePoint(cp);
    const w = charWidth(cp);
    if (col >= start && col + w <= end) out += ch;
    else if (w === 2 && col < end && col + w > start) out += " "; // straddles an edge
    col += w;
    i += ch.length;
    if (col >= end) break;
  }
  return `${out}\x1b[0m`;
}

export type Rgb = [number, number, number];

/**
 * Removes the truecolor foreground/background settings equal to `fg` / `bg`. Those are nvim's Normal colours, painted
 * on every cell; without them the text takes the dashboard's colours, while the terminal program's own colours stay.
 */
export function dropColors(row: string, fg: Rgb | null, bg: Rgb | null): string {
  const same = (a: Rgb | null, v: string[]) => a !== null && a.every((n, i) => n === Number(v[i]));
  return row.replace(/\x1b\[([0-9;]*)m/g, (whole, params: string) => {
    const t = params.split(";");
    const kept: string[] = [];
    for (let i = 0; i < t.length; i++) {
      if ((t[i] === "38" || t[i] === "48") && t[i + 1] === "2" && t.length >= i + 5) {
        const rgb = t.slice(i + 2, i + 5);
        if (same(t[i] === "38" ? fg : bg, rgb)) {
          i += 4;
          continue;
        }
        kept.push(...t.slice(i, i + 5));
        i += 4;
      } else kept.push(t[i]!);
    }
    return kept.length === t.length ? whole : kept.length ? `\x1b[${kept.join(";")}m` : "";
  });
}

// Markdown as terminal lines: headings, lists, quotes, code blocks, tables, and **bold**, *italic*, `code` and links inside text.
// Every line closes its own colour codes, so a line can be cut or scrolled to without the style leaking into the next one.

import { type Callout, calloutEnd, openCallout, singleMath, SINGLE_MATH, tintOf } from "../web/src/markdown.ts";
import { c, visible } from "./term.ts";
import { boldFg, fg, fgCode, PALETTE, t } from "./theme.ts";

type Style = "bold" | "italic" | "code" | "link" | "dim" | "tint" | "";
interface Run {
  text: string;
  style: Style;
  /** The SGR codes of a "tint" run: foreground and/or background. */
  sgr?: string;
}

const paint = (s: string, style: Style, sgr?: string): string =>
  style === "bold" ? c.bold(s) : style === "italic" ? `\x1b[3m${s}\x1b[23m` : style === "code" ? c.cyan(s) : style === "link" ? `\x1b[4m${s}\x1b[24m` : style === "dim" ? c.dim(s) : style === "tint" && sgr ? `\x1b[${sgr}m${s}\x1b[39;49m` : s;

const NAMED: Record<string, number> = { black: 0, red: 1, green: 2, yellow: 3, blue: 4, magenta: 5, cyan: 6, white: 7 };

/** The SGR code for a colour name or hex (`fg` 30s, `bg` 40s), or null for one a terminal cannot be told by name. */
function colorCode(color: string | undefined, bg: boolean): string | null {
  if (!color) return null;
  const named = NAMED[color.toLowerCase()];
  if (named !== undefined) return String((bg ? 40 : 30) + named);
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color)?.[1];
  if (!hex) return null;
  const full = hex.length === 3 ? [...hex].map((d) => d + d).join("") : hex;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  return `${bg ? 48 : 38};2;${r};${g};${b}`;
}

/** What a callout is drawn in: its bar, its title. */
const CALLOUT_COLOR: Record<Callout, number> = { note: 34, tip: 32, important: 35, warning: 33, caution: 31, insight: 36 };

/** `**bold**`, `*italic*` / `_italic_`, `` `code` `` and `[text](url)` as styled runs; anything unmatched stays as written. */
export function inline(text: string): Run[] {
  const out: Run[] = [];
  const re = new RegExp(`\`([^\`\\n]+)\`|\\*\\*([^*\\n]+?)\\*\\*|(?<![\\w*])\\*([^*\\s][^*\\n]*?)\\*(?![\\w*])|(?<![\\w])_([^_\\s][^_\\n]*?)_(?![\\w])|\\[([^\\]\\n]+)\\]\\(([^)\\s]+)\\)|(${SINGLE_MATH.source})`, "g");
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), style: "" });
    if (m[1] !== undefined) out.push({ text: m[1], style: "code" });
    else if (m[2] !== undefined) out.push({ text: m[2], style: "bold" });
    else if (m[3] !== undefined || m[4] !== undefined) out.push({ text: (m[3] ?? m[4])!, style: "italic" });
    else if (m[7] !== undefined) out.push(tinted(m[7]));
    else out.push({ text: m[5]!, style: "link" }, { text: ` (${m[6]})`, style: "dim" });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), style: "" });
  return out;
}

/** `$\textcolor{red}{words}$` as coloured text; other TeX, or a colour with no code here, stays as typed. */
function tinted(span: string): Run {
  const tex = singleMath(span);
  const t = tex === null ? null : tintOf(tex);
  const sgr = t && [colorCode(t.color, false), colorCode(t.bg, true)].filter(Boolean).join(";");
  return t && sgr ? { text: t.text, style: "tint", sgr } : { text: span, style: "" };
}

/** Styled runs broken into lines of at most `width` visible characters, at spaces where possible; `first` and `rest` start each line. */
function flow(runs: Run[], width: number, first: string, rest: string): string[] {
  const words: Run[] = [];
  for (const r of runs) for (const part of r.text.split(/(\s+)/)) if (part) words.push({ ...r, text: part });
  const lines: string[] = [];
  let cur = "";
  let len = 0;
  let prefix = first;
  const room = () => Math.max(8, width - visible(prefix));
  const flush = () => {
    lines.push(prefix + cur.replace(/\s+$/, ""));
    prefix = rest;
    cur = "";
    len = 0;
  };
  for (const w of words) {
    const space = /^\s+$/.test(w.text);
    if (space) {
      if (len > 0) {
        cur += " ";
        len++;
      }
      continue;
    }
    let text = w.text;
    if (len > 0 && len + [...text].length > room()) flush();
    // A word longer than a whole line is cut at the width.
    while ([...text].length > room()) {
      const chars = [...text];
      cur += paint(chars.slice(0, room()).join(""), w.style, w.sgr);
      text = chars.slice(room()).join("");
      flush();
    }
    cur += paint(text, w.style, w.sgr);
    len += [...text].length;
  }
  if (cur || lines.length === 0) flush();
  return lines;
}

const rowCells = (line: string): string[] => line.trim().replace(/^\||\|$/g, "").split("|").map((s) => s.trim());
const isDivider = (line: string): boolean => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line) && line.includes("-");

/** A table as aligned columns, cut to the width: a header row, a rule, then the rows. */
function table(rows: string[][], width: number): string[] {
  const cols = Math.max(...rows.map((r) => r.length));
  const cell = (r: string[], i: number) => (r[i] ?? "").replace(/[`*]/g, "");
  const natural = Array.from({ length: cols }, (_, i) => Math.max(...rows.map((r) => [...cell(r, i)].length), 1));
  const budget = Math.max(cols * 4, width - 3 * (cols - 1));
  const total = natural.reduce((a, b) => a + b, 0);
  const sizes = total <= budget ? natural : natural.map((n) => Math.max(4, Math.floor((n * budget) / total)));
  const fit = (s: string, n: number) => {
    const chars = [...s];
    return (chars.length > n ? `${chars.slice(0, n - 1).join("")}…` : s) + " ".repeat(Math.max(0, n - Math.min(chars.length, n)));
  };
  const line = (r: string[]) => sizes.map((n, i) => fit(cell(r, i), n)).join(t.border(" │ ")).replace(/\s+$/, "");
  return [boldFg(PALETTE.cyan, line(rows[0]!)), t.border(sizes.map((n) => "─".repeat(n)).join("─┼─")), ...rows.slice(1).map((r) => t.fg(line(r)))];
}

/** `text` as styled terminal lines at most `width` wide. */
export function markdownLines(text: string, width: number): string[] {
  const out: string[] = [];
  const src = text.replace(/\r\n?/g, "\n").replace(/\t/g, "  ").split("\n");
  const w = Math.max(10, width);
  for (let i = 0; i < src.length; i++) {
    const raw = src[i]!;
    const call = openCallout(raw);
    const end = call ? calloutEnd(src, i, call.colons) : -1;
    if (call && end >= 0) {
      const bar = `\x1b[${CALLOUT_COLOR[call.name]}m▎\x1b[39m `;
      out.push(bar + `\x1b[1;${CALLOUT_COLOR[call.name]}m${call.title}\x1b[22;39m`);
      for (const l of markdownLines(src.slice(i + 1, end).join("\n"), w - 2)) out.push(bar + l);
      i = end;
      continue;
    }
    const fence = /^\s*(```|~~~)\s*(\S*)/.exec(raw);
    if (fence) {
      const close = fence[1]!;
      if (fence[2]) out.push(t.muted(`  ${fence[2]}`));
      for (i++; i < src.length && !src[i]!.trimStart().startsWith(close); i++) {
        const chars = [...src[i]!];
        for (let at = 0; at === 0 || at < chars.length; at += w - 2) out.push(t.green(`  ${chars.slice(at, at + w - 2).join("")}`));
      }
      continue;
    }
    if (raw.includes("|") && i + 1 < src.length && isDivider(src[i + 1]!) && !isDivider(raw)) {
      const rows = [rowCells(raw)];
      for (i += 2; i < src.length && src[i]!.includes("|") && src[i]!.trim() !== ""; i++) rows.push(rowCells(src[i]!));
      i--;
      out.push(...table(rows, w));
      continue;
    }
    const heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(raw);
    if (heading) {
      const pCode = fgCode(PALETTE.purple);
      out.push(
        ...flow(inline(heading[2]!).map((r) => ({ ...r, style: r.style || "bold" })), w, "", "").map((l) =>
          `${pCode}${l.replace(/\x1b\[39m/g, `\x1b[39m${pCode}`)}\x1b[39m`,
        ),
      );
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(raw)) {
      out.push(t.border("─".repeat(Math.min(w, 40))));
      continue;
    }
    const quote = /^\s*>\s?(.*)$/.exec(raw);
    if (quote) {
      out.push(...flow(inline(quote[1]!), w, fg(PALETTE.muted, "▎ "), fg(PALETTE.muted, "▎ ")));
      continue;
    }
    const item = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(raw);
    if (item) {
      const depth = Math.floor(item[1]!.length / 2);
      const bullet = /\d/.test(item[2]!) ? item[2]! : "•";
      const pad = "  ".repeat(depth);
      out.push(...flow(inline(item[3]!), w, `${pad}${t.pink(bullet)} `, `${pad}${" ".repeat([...bullet].length + 1)}`));
      continue;
    }
    if (!raw.trim()) {
      if (out.length && out[out.length - 1] !== "") out.push("");
      continue;
    }
    out.push(...flow(inline(raw.trim()), w, "", ""));
  }
  while (out.length && out[out.length - 1] === "") out.pop();
  return out;
}

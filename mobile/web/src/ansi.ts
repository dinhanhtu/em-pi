// Minimal SGR parser: colours, bold, dim, underline, reverse. Everything else
// (cursor moves, OSC, other CSI) is dropped so raw escapes never reach the page
// and no HTML is ever built from terminal output.

export interface Style {
  fg?: string;
  bg?: string;
  bold?: boolean;
  dim?: boolean;
  underline?: boolean;
  reverse?: boolean;
}
export interface Span {
  text: string;
  style: Style;
}

// eslint-disable-next-line no-control-regex
const ESC = /\x1b(?:\[([0-9;:?]*)([@-~])|\][^\x07\x1b]*(?:\x07|\x1b\\)|[ -/]+[0-~]|[@-Z\\-_])/g;

const palette = (n: number): string => {
  if (n < 16) return `var(--ansi-${n})`;
  if (n >= 232) {
    const v = 8 + (n - 232) * 10;
    return `rgb(${v},${v},${v})`;
  }
  const i = n - 16;
  const level = (x: number) => (x === 0 ? 0 : 55 + x * 40);
  return `rgb(${level(Math.floor(i / 36))},${level(Math.floor(i / 6) % 6)},${level(i % 6)})`;
};

function apply(style: Style, params: number[]): Style {
  const s = { ...style };
  for (let i = 0; i < params.length; i++) {
    const p = params[i]!;
    if (p === 0) return apply({}, params.slice(i + 1));
    if (p === 1) s.bold = true;
    else if (p === 2) s.dim = true;
    else if (p === 4) s.underline = true;
    else if (p === 7) s.reverse = true;
    else if (p === 22) s.bold = s.dim = false;
    else if (p === 24) s.underline = false;
    else if (p === 27) s.reverse = false;
    else if (p >= 30 && p <= 37) s.fg = palette(p - 30);
    else if (p >= 90 && p <= 97) s.fg = palette(p - 90 + 8);
    else if (p >= 40 && p <= 47) s.bg = palette(p - 40);
    else if (p >= 100 && p <= 107) s.bg = palette(p - 100 + 8);
    else if (p === 39) delete s.fg;
    else if (p === 49) delete s.bg;
    else if (p === 38 || p === 48) {
      const key = p === 38 ? "fg" : "bg";
      if (params[i + 1] === 5 && params[i + 2] !== undefined) {
        s[key] = palette(Math.min(255, params[i + 2]!));
        i += 2;
      } else if (params[i + 1] === 2 && params[i + 4] !== undefined) {
        s[key] = `rgb(${params[i + 2]},${params[i + 3]},${params[i + 4]})`;
        i += 4;
      }
    }
  }
  return s;
}

export function parseAnsi(input: string): Span[] {
  const spans: Span[] = [];
  let style: Style = {};
  let last = 0;
  const push = (text: string) => {
    if (text) spans.push({ text, style });
  };
  for (const m of input.matchAll(ESC)) {
    push(input.slice(last, m.index));
    last = m.index + m[0].length;
    if (m[2] === "m") style = apply(style, (m[1] ?? "").split(/[;:]/).map((n) => Number(n) || 0));
  }
  push(input.slice(last));
  return spans;
}

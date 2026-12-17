// Titanium Dracula truecolor palette and layout helpers for the terminal UI, matching themes/titanium-dracula.json.

import { clip, visible } from "./term.ts";

/** Hex colors from themes/titanium-dracula.json. */
export const PALETTE = {
  darkTitanium: "#0f1216",
  brushedTitanium: "#151820",
  subtleGray: "#2a3038",
  borderMuted: "#1f252d",
  borderAccent: "#00b4ff",
  selectedBg: "#003b52",
  userBg: "#3A3746",
  okBg: "#12261e",
  errBg: "#281316",
  warnBg: "#261d12",
  fg: "#F8F8F2",
  dimAluminum: "#9ca3b0",
  muted: "#6272A4",
  cyan: "#8BE9FD",
  green: "#50FA7B",
  orange: "#FFB86C",
  pink: "#FF79C6",
  purple: "#BD93F9",
  red: "#FF5555",
  yellow: "#F1FA8C",
} as const;

function rgb(hex: string): [number, number, number] {
  const h = hex.startsWith("#") ? hex.slice(1) : hex;
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export const fgCode = (hex: string): string => {
  const [r, g, b] = rgb(hex);
  return `\x1b[38;2;${r};${g};${b}m`;
};

export const bgCode = (hex: string): string => {
  const [r, g, b] = rgb(hex);
  return `\x1b[48;2;${r};${g};${b}m`;
};

export const fg = (hex: string, s: string): string => `${fgCode(hex)}${s}\x1b[39m`;
export const bg = (hex: string, s: string): string => `${bgCode(hex)}${s}\x1b[49m`;
export const boldFg = (hex: string, s: string): string => `\x1b[1m${fgCode(hex)}${s}\x1b[39;22m`;

/** Semantic color helpers aligned with omp's Titanium Dracula tokens. */
export const t = {
  fg: (s: string) => fg(PALETTE.fg, s),
  soft: (s: string) => fg(PALETTE.dimAluminum, s),
  muted: (s: string) => fg(PALETTE.muted, s),
  accent: (s: string) => boldFg(PALETTE.purple, s),
  purple: (s: string) => fg(PALETTE.purple, s),
  cyan: (s: string) => fg(PALETTE.cyan, s),
  green: (s: string) => fg(PALETTE.green, s),
  orange: (s: string) => fg(PALETTE.orange, s),
  pink: (s: string) => fg(PALETTE.pink, s),
  red: (s: string) => fg(PALETTE.red, s),
  yellow: (s: string) => fg(PALETTE.yellow, s),
  blue: (s: string) => fg(PALETTE.borderAccent, s),
  border: (s: string) => fg(PALETTE.subtleGray, s),
  bold: (s: string) => boldFg(PALETTE.fg, s),
  pill: (text: string, active: boolean, activeBg = PALETTE.selectedBg): string =>
    active ? fillBg(boldFg(PALETTE.fg, ` ${text} `), activeBg) : fg(PALETTE.dimAluminum, ` ${text} `),
  badge: (text: string, textHex: string, backHex: string): string => fillBg(boldFg(textHex, ` ${text} `), backHex),
} as const;

/** Wraps `text` in a persistent background color across `39m`/`49m`/`0m` resets inside `text`. */
export function fillBg(text: string, hex: string): string {
  const code = bgCode(hex);
  const kept = text.replace(/\x1b\[(?:0|49)m/g, (m) => `${m}${code}`);
  return `${code}${kept}\x1b[49m`;
}

/** Pads `line` to `width` visible cells with an optional full-width background fill. */
export function paintRow(line: string, width: number, backHex?: string): string {
  const fit = clip(line, width);
  const fill = " ".repeat(Math.max(0, width - visible(fit)));
  return backHex ? fillBg(fit + fill, backHex) : fit + fill;
}

/** Highlighted list row with a Titanium accent bar on the left and soft `#003b52` fill when selected. */
export function selectRow(line: string, selected: boolean, width: number, accentHex: string = PALETTE.borderAccent): string {
  if (!selected) return clip(`  ${line}`, width);
  return paintRow(`${fg(accentHex, "▎")} ${line}`, width, PALETTE.selectedBg);
}

/** Rounded box frame (`╭─╮│╰─╯`) around `inner` lines, clipped strictly to `width`. */
export function roundBox(inner: string[], width: number, title?: string, borderHex: string = PALETTE.borderAccent, backHex?: string): string[] {
  if (width < 6) return inner.map((l) => clip(l, width));
  const innerW = width - 4;
  const label = title ? ` ${clip(title, Math.max(1, innerW - 2))} ` : "";
  const labelLen = visible(label);
  const topRight = Math.max(0, width - 3 - labelLen);
  const top = `${fg(borderHex, "╭─")}${boldFg(PALETTE.fg, label)}${fg(borderHex, `${"─".repeat(topRight)}╮`)}`;
  const bot = fg(borderHex, `╰${"─".repeat(width - 2)}╯`);
  const rows = inner.map((l) => {
    const body = paintRow(clip(l, innerW), innerW);
    return `${fg(borderHex, "│")} ${body} ${fg(borderHex, "│")}`;
  });
  return [top, ...rows, bot].map((l) => (backHex ? fillBg(l, backHex) : l));
}

/** Formats key hints like `↑↓ move · q quit` on a status bar while keeping each `key action` phrase intact. */
export function formatHints(hint: string): string {
  return hint
    .split(" · ")
    .map((part) => {
      if (part === "q quit" || part === "q back" || part.startsWith("Esc ")) return t.muted(part);
      if (part.startsWith("Enter ") || part.startsWith("O OK all")) return t.cyan(part);
      return t.soft(part);
    })
    .join(t.border(" │ "));
}

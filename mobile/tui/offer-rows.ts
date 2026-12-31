import { visible, wrap } from "./term.ts";
import { PALETTE, paintRow, t } from "./theme.ts";

const HINT = " · s sends it";

/**
 * The agent's suggested message over up to three rows instead of cut at the edge: it is read in full before it is sent with `s`.
 * The hint follows the text, on a row of its own when the last one is full.
 */
export function offerRows(offer: string, w: number): string[] {
  const lines = wrap(offer, Math.max(8, w - 3));
  const shown = lines.slice(0, 3);
  if (lines.length > 3) shown[2] = `${shown[2]!.replace(/\s*\S{0,2}$/, "")}…`;
  const hintFits = 3 + visible(shown.at(-1)!) + HINT.length <= w;
  const rows = shown.map((line, i) => `${i === 0 ? t.green("↵") : " "} ${t.fg(line)}${hintFits && i === shown.length - 1 ? t.muted(HINT) : ""}`);
  if (!hintFits) rows.push(`  ${t.muted(HINT.slice(3))}`);
  return rows.map((r) => paintRow(r, w, PALETTE.darkTitanium));
}

/** Up to two muted rows summarizing what the agent just finished, shown above the suggested reply and message box. */
export function recapRows(recap: string, w: number): string[] {
  const lines = wrap(recap, Math.max(8, w - 3));
  const shown = lines.slice(0, 2);
  if (lines.length > 2) shown[1] = `${shown[1]!.replace(/\s*\S{0,2}$/, "")}…`;
  return shown.map((line, i) => paintRow(`${i === 0 ? t.muted("·") : " "} ${t.muted(line)}`, w, PALETTE.darkTitanium));
}

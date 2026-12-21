import { wrap } from "./term.ts";
import { PALETTE, paintRow, t } from "./theme.ts";

/**
 * A notice over up to `max` rows, so a long one ("Lost the connection to the server (it may be restarting). Try again in a few
 * seconds") is read whole instead of cut at the edge. A longer one ends in an ellipsis on its last row.
 */
export function toastRows(toast: { text: string; bad: boolean }, w: number, max = 3): string[] {
  const lines = wrap(toast.text, Math.max(8, w - 3));
  const shown = lines.slice(0, max);
  if (lines.length > max) shown[max - 1] = `${shown[max - 1]!.replace(/\s*\S{0,2}$/, "")}…`;
  const bg = toast.bad ? PALETTE.errBg : PALETTE.okBg;
  return shown.map((line, i) => paintRow(toast.bad ? t.red(` ${i === 0 ? "✗" : " "} ${line}`) : t.green(` ${i === 0 ? "✓" : " "} ${line}`), w, bg));
}

import { clip, wrap } from "./term.ts";
import { PALETTE, paintRow, t } from "./theme.ts";

/** What omp titled an unnamed pane's session, one row under its title as on the phone's card; a name already says what the pane is. */
export const sessionTitleRow = (title: string, on: boolean, w: number): string =>
  on ? paintRow(`${t.blue("│")}   ${t.cyan(title)}`, w, PALETTE.brushedTitanium) : clip(`    ${t.cyan(title)}`, w);

/**
 * The line under a pane in the list, over up to two rows instead of cut at the edge: what was last asked or answered is a sentence.
 * The selected pane's rows are lit and `mark` leads them, as `s` does for the message it can send.
 */
export function previewRows(text: string, mark: string, on: boolean, w: number): string[] {
  const lead = mark ? 2 : 0;
  const lines = wrap(text, Math.max(8, w - 6 - lead));
  const shown = lines.slice(0, 2);
  if (lines.length > 2) shown[1] = `${shown[1]!.replace(/\s*\S{0,2}$/, "")}…`;
  if (!shown.length) shown.push("");
  return shown.map((line, i) =>
    on ? paintRow(`${t.blue("│")}   ${i === 0 && mark ? `${t.green(mark)} ` : " ".repeat(lead)}${mark ? t.fg(line) : t.soft(line)}`, w, PALETTE.brushedTitanium) : clip(`    ${t.muted(line)}`, w),
  );
}

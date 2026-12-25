import { parseAnsi } from "./ansi.ts";

/**
 * A terminal capture ends with the empty rows under the cursor (tmux returns the whole pane), so a shell that has only
 * just printed its prompt shows blank space at the bottom and the prompt line sits above the fold once the keyboard
 * shortens the box. Dropping those rows makes the last line the cursor line. A row that holds only colour codes is empty too.
 */
export function trimBlankTail(text: string): string {
  const rows = text.split("\n");
  let end = rows.length;
  while (end > 0 && parseAnsi(rows[end - 1]!).every((s) => s.text.trim() === "")) end--;
  return rows.slice(0, end).join("\n");
}

const SEP = " · ";

/**
 * The key hints split into rows that fit `w`, breaking only between phrases so "p/P/f sync" is never cut in half. A terminal
 * of 80 columns clipped the long Git and pane hints, hiding the keys that were added last; a hint that still does not fit
 * `max` rows is left for the caller's clip.
 */
export function hintRows(hint: string, w: number, max = 3): string[] {
  const room = Math.max(8, w - 1); // one space of margin before the first phrase
  const rows: string[] = [];
  for (const part of hint.split(SEP)) {
    const last = rows.length - 1;
    if (last >= 0 && [...rows[last]!].length + SEP.length + [...part].length <= room) rows[last] += SEP + part;
    else if (rows.length < max) rows.push(part);
    else rows[last] += SEP + part;
  }
  return rows.length ? rows : [""];
}

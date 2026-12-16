// Day headings for the Sessions list: the cards are newest first, so a heading where the local day changes lets a long
// list be scanned by when ("Yesterday") instead of reading every "17h ago" line.

const dayKey = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** "Today", "Yesterday", else the weekday and date (with the year once it is not this year's). */
export function dayHeading(ms: number, now = Date.now()): string {
  if (dayKey(ms) === dayKey(now)) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (dayKey(ms) === dayKey(yesterday.getTime())) return "Yesterday";
  const sameYear = new Date(ms).getFullYear() === new Date(now).getFullYear();
  return new Date(ms).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

/** The heading to show above each row that starts a new day, by session id; rows are in the order they are listed. */
export function dayHeadings(rows: { id: string; updated: number }[], now = Date.now()): Map<string, string> {
  const out = new Map<string, string>();
  let prev = "";
  for (const r of rows) {
    const key = dayKey(r.updated);
    if (key !== prev) out.set(r.id, dayHeading(r.updated, now));
    prev = key;
  }
  return out;
}

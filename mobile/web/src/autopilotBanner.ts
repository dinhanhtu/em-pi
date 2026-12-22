const clock = (d: Date, locale?: string) => d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });

const DAY_MS = 86_400_000;
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/**
 * When autopilot stops, in words. A bare "12:35 AM" read at 4 pm says nothing about whether it is the hour just past
 * or eight hours ahead, so a stop on another day names it.
 */
export function untilLabel(until: number, now: number, locale?: string): string {
  const end = new Date(until);
  const days = Math.round((dayStart(end) - dayStart(new Date(now))) / DAY_MS);
  if (days <= 0) return clock(end, locale);
  if (days === 1) return `tomorrow ${clock(end, locale)}`;
  return `${end.toLocaleDateString(locale, { weekday: "short" })} ${clock(end, locale)}`;
}

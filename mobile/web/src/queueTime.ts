// When a queued message may go out. The agent must also be idle: the server holds the message until it is.

/** A quota that resets gets this long to actually be usable before the message is sent. */
export const RESET_MARGIN_MS = 60_000;

/** Uploads are kept a week; a message with pictures may wait this long plus the day it can go stale. The server refuses more. */
export const MAX_FILE_AHEAD_MS = 5 * 86_400_000;

/** Whether a quota reset may be picked as the send time: with pictures attached, one farther than the pictures' horizon is refused. */
export function resetOfferable(resetsAtSec: number, pictures: boolean, now: number = Date.now()): boolean {
  return !pictures || resetsAtSec * 1000 + RESET_MARGIN_MS <= now + MAX_FILE_AHEAD_MS;
}

/** The next time the clock reads `hhmm` (local), today if that is still ahead, else tomorrow; null for a value that is not HH:MM. */
export function nextClock(hhmm: string, now: Date = new Date()): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!m) return null;
  const at = new Date(now);
  at.setHours(Number(m[1]), Number(m[2]), 0, 0);
  if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 1);
  return at.getTime();
}

export type When = { kind: "idle" } | { kind: "in"; minutes: number } | { kind: "clock"; hhmm: string } | { kind: "reset"; resetsAtSec: number };

/** The `at` to send for a choice: undefined means "as soon as the agent is idle"; null means the choice is not usable. */
export function whenToAt(w: When, now: number = Date.now()): number | undefined | null {
  if (w.kind === "idle") return undefined;
  if (w.kind === "in") return now + w.minutes * 60_000;
  if (w.kind === "clock") return nextClock(w.hhmm, new Date(now));
  return w.resetsAtSec * 1000 > now ? w.resetsAtSec * 1000 + RESET_MARGIN_MS : null;
}

/** "when idle", "at 14:05" or "tomorrow 09:00": the row under a queued message. */
export function dueLabel(notBefore: number, createdAt: number, now: number = Date.now()): string {
  if (notBefore - createdAt < 1000) return "when idle";
  const at = new Date(notBefore);
  const clock = at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const day = at.toDateString() === new Date(now).toDateString() ? "" : `${at.toLocaleDateString([], { weekday: "short" })} `;
  return `${notBefore > now ? "at" : "was due"} ${day}${clock}`;
}

/** Form values to restore when editing a queued item: future timed items restore `At HH:MM`, idle ones keep `idle`. */
export function queuedSchedule(notBefore: number, createdAt: number, now = Date.now()): { when: "idle" | "clock"; hhmm?: string } {
  if (notBefore - createdAt < 1000 || notBefore <= now) return { when: "idle" };
  const at = new Date(notBefore);
  const pad = (n: number) => String(n).padStart(2, "0");
  return { when: "clock", hhmm: `${pad(at.getHours())}:${pad(at.getMinutes())}` };
}

/** Confirmation text if editing a queued message replaces a draft or drops attached pictures; null when no confirm is needed. */
export function editQueuedPrompt(draft: string, pictures: number): string | null {
  const parts = [
    draft.trim() ? "replace what is in the box" : "",
    pictures > 0 ? `drop the ${pictures} attached picture${pictures === 1 ? "" : "s"}` : "",
  ].filter(Boolean);
  return parts.length ? `Editing this queued message will ${parts.join(" and ")}. Continue?` : null;
}

// The phone's *Jump to a time* in the text client: a session transcript opens at a moment instead of at its end
// (`GET /api/sessions/:id?span=1` for the first and last message, `?time=` for the message at or after a time).
// What is typed is read as local time, relative to the session's last message as the phone's presets are.

export interface JumpSpan {
  first: number;
  last: number;
}

export interface Jump {
  text: string;
  span: JumpSpan;
}

export const JUMP_BAD = "Not a time: try start, end, 1h, 2d, 09:30, 12-25 14:00 or 2026-12-25.";

const enc = encodeURIComponent;
export const spanPath = (id: string): string => `/api/sessions/${enc(id)}?span=1`;
export const timePath = (id: string, ms: number): string => `/api/sessions/${enc(id)}?time=${Math.max(0, Math.round(ms))}`;
/** The transcript from a message on, oldest first, as a search hit or a pin opens it. */
export const afterPath = (id: string, at: number): string => `/api/sessions/${enc(id)}?after=${at}&limit=40`;

export function startJump(span: { first: string; last: string }): Jump | null {
  const first = Date.parse(span.first);
  const last = Date.parse(span.last);
  return Number.isNaN(first) || Number.isNaN(last) ? null : { text: "", span: { first, last } };
}

const UNIT_MS: Record<string, number> = { m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 };

/** A local date and time, or null when the numbers do not make one (a 31st of February must not roll into March). */
function local(y: number, mo: number, d: number, h: number, mi: number): number | null {
  const at = new Date(y, mo - 1, d, h, mi);
  return at.getFullYear() === y && at.getMonth() === mo - 1 && at.getDate() === d && at.getHours() === h && at.getMinutes() === mi ? at.getTime() : null;
}

/** The time (ms) typed: "" or `start`, `end`, `90m` / `1h` / `2d` / `1w` before the last message, `09:30` that time on the last message's day, `12-25 14:00` or `2026-12-25 14:00` (the time is optional); null for anything else. */
export function whenOf(input: string, span: JumpSpan): number | null {
  const s = input.trim().toLowerCase().replace(/\s+ago$/, "");
  if (s === "" || s === "start") return 0;
  if (s === "end") return span.last;
  const ago = /^(\d{1,4})\s*([mhdw])$/.exec(s);
  if (ago) return Math.max(0, span.last - Number(ago[1]) * UNIT_MS[ago[2]!]!);
  const ref = new Date(span.last);
  const clock = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (clock) return local(ref.getFullYear(), ref.getMonth() + 1, ref.getDate(), Number(clock[1]), Number(clock[2]));
  const day = /^(?:(\d{4})-)?(\d{1,2})-(\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?$/.exec(s);
  if (!day) return null;
  return local(day[1] ? Number(day[1]) : ref.getFullYear(), Number(day[2]), Number(day[3]), Number(day[4] ?? 0), Number(day[5] ?? 0));
}

const stamp = (ms: number): string => new Date(ms).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** The line under the transcript while a time is typed. */
export const jumpPrompt = (j: Jump): string => `Jump to (${stamp(j.span.first)} to ${stamp(j.span.last)}) \u203a ${j.text}`;

export const JUMP_HINT = "Enter jump · start · end · 1h · 2d · 09:30 · 12-25 14:00 · Esc cancel";

/** One key at the prompt: edits what is typed; "go" and "back" are for the caller to act on. */
export function jumpKey(j: Jump, k: string): "go" | "back" | null {
  if (k === "esc") return "back";
  if (k === "enter") return "go";
  if (k === "backspace") j.text = [...j.text].slice(0, -1).join("");
  else if ([...k].length === 1) j.text += k;
  return null;
}

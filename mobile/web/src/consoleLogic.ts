// Pure parts of the Console view, kept apart from React so bun tests them.

/** A path as one shell word: left bare when that is safe, else single-quoted. */
export function shellWord(path: string): string {
  return /^[\w@%+=:,./~-]+$/.test(path) ? path : `'${path.replace(/'/g, `'\\''`)}'`;
}

/** `text` put where the caret is (replacing a selection), a space either side when it would otherwise run into a word. */
export function insertAt(value: string, start: number, end: number, text: string, spaced = false): { value: string; caret: number } {
  const before = value.slice(0, start);
  const after = value.slice(end);
  const pre = spaced && before && !/\s$/.test(before) ? " " : "";
  const post = spaced && after && !/^\s/.test(after) ? " " : "";
  const inserted = pre + text + post;
  return { value: before + inserted + after, caret: before.length + pre.length + text.length + post.length };
}

/** Walks the commands run before (oldest first, repeats dropped): `at` is a place in the list, or its length for the line being typed. */
export function stepHistory(history: string[], at: number, dir: -1 | 1): number {
  return Math.min(history.length, Math.max(0, at + dir));
}

/** "3.2 s", "1m 05s": how long a run took or has taken. */
export function took(started: number, ended: number | null, now = Date.now()): string {
  const s = Math.max(0, ((ended ?? now) - started) / 1000);
  if (s < 60) return `${s.toFixed(s < 10 ? 1 : 0)} s`;
  return `${Math.floor(s / 60)}m ${String(Math.floor(s % 60)).padStart(2, "0")}s`;
}

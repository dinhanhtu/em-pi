// The host's zsh history, for the Console input's ghost text: parsed once per change of the file, never per keystroke.

import { statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** Only the end of a long history is read: the commands worth suggesting are the recent ones. */
export const TAIL_BYTES = 2 * 1024 * 1024;
const EXTENDED = /^: \d+:\d+;/;

export const historyPath = (): string => process.env.HISTFILE || join(homedir(), ".zsh_history");

/** A line ends its command unless it ends in an odd number of backslashes (zsh writes a newline inside a command as `\` + newline). */
const continues = (line: string): boolean => (line.match(/\\+$/)?.[0].length ?? 0) % 2 === 1;

/** Commands of a zsh history file (extended `: ts:dur;cmd` or plain lines), newest first, each kept once at its latest use. */
export function parseHistory(text: string): string[] {
  const entries: string[] = [];
  let open: string | null = null;
  for (const raw of text.split("\n")) {
    const line = open === null ? raw.replace(EXTENDED, "") : raw;
    const joined: string = open === null ? line : `${open}\n${line}`;
    if (continues(line)) {
      open = joined.slice(0, -1);
      continue;
    }
    open = null;
    const command = joined.trim();
    if (command) entries.push(command);
  }
  if (open?.trim()) entries.push(open.trim());
  const seen = new Set<string>();
  const out: string[] = [];
  for (let i = entries.length - 1; i >= 0; i--) {
    if (seen.has(entries[i]!)) continue;
    seen.add(entries[i]!);
    out.push(entries[i]!);
  }
  return out;
}

/** The commands that continue `prefix` (case-sensitive, never the prefix itself), in the order given. One-line only: the input holds one line. */
export function matchPrefix(commands: string[], prefix: string, limit: number): string[] {
  const out: string[] = [];
  for (const c of commands) {
    if (out.length >= limit) break;
    if (c.length > prefix.length && c.startsWith(prefix) && !c.includes("\n")) out.push(c);
  }
  return out;
}

let cache: { path: string; mtime: number; size: number; commands: string[] } | null = null;

/** The parsed history, newest first; empty when the file is missing or unreadable. Re-parsed only when its mtime or size changes. */
export async function loadHistory(path = historyPath()): Promise<string[]> {
  try {
    const st = statSync(path);
    if (cache && cache.path === path && cache.mtime === st.mtimeMs && cache.size === st.size) return cache.commands;
    const start = Math.max(0, st.size - TAIL_BYTES);
    let text = await Bun.file(path).slice(start, st.size).text();
    if (start > 0) text = text.slice(text.indexOf("\n") + 1); // the first line is cut
    cache = { path, mtime: st.mtimeMs, size: st.size, commands: parseHistory(text) };
    return cache.commands;
  } catch {
    return [];
  }
}

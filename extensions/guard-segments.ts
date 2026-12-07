// dcg asks about commands that are routine when read as a whole: a `mv` inside ~/.cargo/bin, ~/.local/bin or ~/Develop
// (`core.filesystem:mv-sensitive-source-root-home` fires on any `mv` that names a home path), and an `rm -rf` of something under
// /tmp that is reached through `cd /tmp/x; rm -rf s/*` (dcg's own temp exemption covers only an absolute path without a glob).
// This takes those segments out of a command, so dcg can be asked again about all the rest of it. It also drops comments: a
// comment that contains the word `case` ("# the new case fails") makes dcg lose track of `V=$(mktemp -d)` above it, and the
// `echo x > $V/a` below then asks as a redirect to a dynamic path.

import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, normalize, resolve, sep } from "node:path";
import { type Word, words } from "./guard-rm.ts";

const MV_FLAGS = /^-[fnvi]+$|^--$/;
const RM_FLAGS = /^-[rRfvdI]+$|^--(recursive|force|verbose|dir)$|^--$/;
const TEMP = ["/tmp", "/var/tmp"];

const home = (): string => homedir();
const expand = (p: string): string => (p === "~" || p.startsWith("~/") ? join(home(), p.slice(1)) : p);
const strictlyInside = (path: string, roots: string[]): boolean => roots.some((r) => path.startsWith(r + sep));

/** An absolute path with no `..` and no variable, or null. A relative one is made absolute against `cwd` (null when that is unknown). */
function absolute(text: string, cwd: string | null): string | null {
  const p = expand(text);
  if (p.split("/").includes("..") || p.includes("$")) return null;
  if (p.startsWith("/")) return normalize(p);
  return cwd === null ? null : resolve(cwd, p);
}

function isDevMove(w: Word[]): boolean {
  if (w.length < 3 || w[0]!.text !== "mv") return false;
  const args = w.slice(1);
  if (args.some((a) => a.glob || (a.text.startsWith("-") && !MV_FLAGS.test(a.text)))) return false;
  const paths = args.filter((a) => !MV_FLAGS.test(a.text));
  const roots = [join(home(), ".cargo", "bin"), join(home(), ".local", "bin"), join(home(), "Develop")];
  return paths.length >= 2 && paths.every((p) => {
    const abs = absolute(p.text, null);
    return abs !== null && strictlyInside(abs, roots);
  });
}

/** A temp folder's real path, so a link in /tmp that leads elsewhere does not count. */
const realTemp = (dir: string): string => {
  try {
    return realpathSync(dir);
  } catch {
    return dir;
  }
};

function isTempRemoval(w: Word[], cwd: string | null): boolean {
  if (w.length < 2 || w[0]!.text !== "rm") return false;
  const args = w.slice(1);
  if (args.some((a) => a.text.startsWith("-") && !RM_FLAGS.test(a.text))) return false;
  const targets = args.filter((a) => !RM_FLAGS.test(a.text));
  return targets.length > 0 && targets.every((t) => {
    const abs = absolute(t.text, cwd);
    if (abs === null) return false;
    const last = abs.slice(abs.lastIndexOf("/") + 1);
    if (/[*?[]/.test(abs.slice(0, abs.length - last.length))) return false; // a glob is allowed only in the last name
    const parent = realTemp(dirname(abs));
    // `s/*` empties a folder below /tmp; `/tmp/*` would empty /tmp itself, so the folder must be strictly inside
    if (t.glob || /[*?[]/.test(last)) return strictlyInside(parent, TEMP);
    return (TEMP.includes(parent) || strictlyInside(parent, TEMP)) && strictlyInside(abs, TEMP);
  });
}

interface Pieces {
  segs: string[];
  /** seps[i] follows segs[i]; "" after the last one. */
  seps: string[];
  /** A comment was left out of the segments. */
  stripped: boolean;
}

/**
 * The command cut at top-level `;`, `&&`, `||`, `|`, `&` and newlines; null when its quoting cannot be followed. With `comments`,
 * a `#` that starts a word (outside quotes) ends the line for the segments: the comment is left out.
 */
function cut(command: string, comments: boolean): Pieces | null {
  const segs: string[] = [];
  const seps: string[] = [];
  let seg = "";
  let stripped = false;
  let quote: "'" | '"' | null = null;
  let escapedAt = -1; // where the segment ended after a backslash pair: that space is part of a word, not between two
  for (let i = 0; i < command.length; i++) {
    const ch = command[i]!;
    if (ch === "\\") {
      seg += ch + (command[++i] ?? "");
      escapedAt = seg.length;
    } else if (quote) {
      seg += ch;
      if (ch === quote) quote = null;
    } else if (comments && ch === "#" && (seg === "" || (/\s$/.test(seg) && seg.length !== escapedAt))) {
      const end = command.indexOf("\n", i);
      i = end < 0 ? command.length : end - 1;
      stripped = true;
    } else if (ch === "'" || ch === '"') {
      seg += ch;
      quote = ch;
    } else if (ch === ";" || ch === "&" || ch === "|" || ch === "\n") {
      let sep = ch;
      while ((ch === "&" || ch === "|") && command[i + 1] === ch) sep += command[++i];
      segs.push(seg);
      seps.push(sep);
      seg = "";
    } else seg += ch;
  }
  if (quote) return null;
  segs.push(seg);
  seps.push("");
  return { segs, seps, stripped };
}

const PLAIN_SEP = new Set(["", ";", "&&", "\n"]);

/**
 * `command` with each top-level `mv` that stays inside the allowed folders, and each `rm` of something under /tmp, replaced by
 * `:`; the same string when there is none or when its quoting cannot be followed. `cwd` is where the command starts; a plain
 * `cd /abs/path` moves it for the segments after, and anything else about the folder makes relative paths unknown. Other
 * commands, pipes and separators are kept as written, so dcg still judges them.
 */
export function withoutSafeSegments(command: string, cwd: string | null): string {
  // Not with a heredoc: an unquoted one runs `$(…)` even on a line that looks like a comment, and dcg must see that.
  const p = cut(command, !command.includes("<<"));
  if (!p) return command;
  let here = cwd;
  let changed = false;
  const out = p.segs.map((seg, i) => {
    const text = seg.trim();
    const w = text === "" ? null : words(text);
    if (w && w[0]!.text === "cd") {
      const plain = PLAIN_SEP.has(p.seps[i]!) && (i === 0 || PLAIN_SEP.has(p.seps[i - 1]!));
      const target = w.length === 2 && !w[1]!.glob ? absolute(w[1]!.text, here) : null;
      here = plain && target !== null ? target : null;
      return seg;
    }
    if (w && (isDevMove(w) || isTempRemoval(w, here))) {
      changed = true;
      return seg.replace(text, ":");
    }
    return seg;
  });
  return changed || p.stripped ? out.map((s, i) => s + p.seps[i]).join("") : command;
}

// omp loads every file in this directory as an extension and refuses one without a factory; this module is only a library for em-safety.ts.
export default function guardSegments(): void {}

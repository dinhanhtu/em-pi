// When an agent removes files inside the folder it is working in, nobody needs to be asked: dcg asks about every `rm -r`, which
// stops routine cleanup (build output, a scratch folder) and, with no person to ask, blocks it. This reads one plain `rm` or
// `unlink` and says whether every path it removes is inside the working folder and not something that cannot be got back or
// belongs to the system. Anything it cannot read with certainty (pipes, `&&`, variables, `~`, `sudo`) is left to dcg.

import { lstatSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, resolve, sep } from "node:path";

const FLAGS = /^-[rRfvdI]+$|^--(recursive|force|verbose|dir)$/;
const GLOB = /[*?[]/;
/** Folders an agent should not remove from, wherever it was started. */
const SYSTEM = ["/etc", "/usr", "/bin", "/sbin", "/lib", "/lib32", "/lib64", "/boot", "/dev", "/proc", "/sys", "/var", "/opt", "/nix", "/root", "/run", "/srv"];
/** Names whose removal loses history or secrets that no rebuild brings back. */
const KEEP = new Set([".git", ".ssh", ".gnupg", ".aws"]);

export interface Word {
  text: string;
  glob: boolean;
}

/** The words of a single simple command, or null for anything with shell syntax beyond quoting. */
export function words(command: string): Word[] | null {
  const out: Word[] = [];
  let cur: Word | null = null;
  let quote: "'" | '"' | null = null;
  for (const ch of command.trim()) {
    if (quote) {
      if (ch === quote) quote = null;
      else if (quote === '"' && /[$`\\]/.test(ch)) return null;
      else cur!.text += ch;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      cur ??= { text: "", glob: false };
    } else if (/\s/.test(ch)) {
      if (ch === "\n") return null;
      if (cur) out.push(cur);
      cur = null;
    } else if (/[;&|<>()$`\\{}!#]/.test(ch)) return null;
    else {
      cur ??= { text: "", glob: false };
      cur.text += ch;
      if (GLOB.test(ch)) cur.glob = true;
    }
  }
  if (quote) return null;
  if (cur) out.push(cur);
  return out;
}

/** The path with symlinks resolved as far as it exists; the last name is kept, since removing a link removes only the link. */
function realish(path: string): string {
  let dir = dirname(path);
  const rest: string[] = [];
  for (;;) {
    try {
      return join(realpathSync(dir), ...rest.reverse(), basename(path));
    } catch {
      const up = dirname(dir);
      if (up === dir) return path;
      rest.push(basename(dir));
      dir = up;
    }
  }
}

function insideWorkFolder(t: Word, cwd: string): boolean {
  const segs = t.text.split("/");
  if (t.text === "" || t.text.startsWith("~")) return false;
  // `..` after a glob cannot be placed, and a glob that starts with a dot could match .git or .env.
  if (t.glob && (segs.includes("..") || segs.some((p) => GLOB.test(p) && p.startsWith(".")))) return false;
  const abs = resolve(cwd, t.text);
  // A glob is judged by the folder it searches: the path before its first glob segment, which must itself be below the working folder.
  const parts = abs.split("/");
  const fixed = t.glob ? parts.slice(0, parts.findIndex((p) => GLOB.test(p))).join("/") || "/" : abs;
  const real = t.glob ? dirname(realish(join(fixed, "-"))) : realish(fixed);
  const root = realpathSync(cwd);
  if (!real.startsWith(root + sep) || SYSTEM.some((x) => real === x || real.startsWith(x + sep))) return false;
  return !real.slice(root.length + 1).split(sep).some((p) => KEEP.has(p)) && (t.glob || !basename(real).startsWith(".env"));
}

/** True when `command` is one `rm` or `unlink` whose every target is inside the working folder `cwd` and none is protected. */
export function isProjectRemoval(command: string, cwd: string): boolean {
  const w = words(command);
  if (!w || w.length < 2 || (w[0]!.text !== "rm" && w[0]!.text !== "unlink") || w[0]!.glob) return false;
  const targets: Word[] = [];
  let flags = true;
  for (const word of w.slice(1)) {
    if (flags && word.text === "--") flags = false;
    else if (flags && word.text.startsWith("-")) {
      if (!FLAGS.test(word.text)) return false;
    } else targets.push(word);
  }
  if (targets.length === 0) return false;
  try {
    const root = realpathSync(cwd);
    if (root === "/" || root === realpathSync(homedir()) || SYSTEM.some((s) => root === s)) return false;
    return targets.every((t) => {
      if (!t.glob) {
        try {
          if (lstatSync(resolve(cwd, t.text)).isSymbolicLink() && t.text.endsWith("/")) return false; // `link/` names what it points to
        } catch {
          /* not there: rm will say so */
        }
      }
      return insideWorkFolder(t, cwd);
    });
  } catch {
    return false;
  }
}

// omp loads every file in this directory as an extension and refuses one without a factory; this module is only a library for em-safety.ts.
export default function guardRm(): void {}

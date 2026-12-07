// dcg asks "heredoc.posix:inline-launcher-unverified" for any `node -e '…'` that its parser cannot place in one line, in practice
// an env assignment continued over a backslash-newline. Nothing in such a command is hidden from a reader, so this recognises the
// plain shape (literal values only) and lets that one rule through. dcg has no way to say "this rule, for this shape", so the
// shape lives here; every other rule dcg raises about the same command still applies.

export const INLINE_LAUNCHER_RULE = "heredoc.posix:inline-launcher-unverified";

const LITERAL = String.raw`[^\s'"$\`\\~;&|<>(){}*?!#]+`;
const VALUE = String.raw`(?:'[^']*'|"[^"$\`\\]*"|[^\s'"$\`\\~;&|<>(){}*?!#]*)`;
const SHAPE = new RegExp(
  String.raw`^(?:cd[ \t]+${LITERAL}[ \t]*(?:\n|&&)[ \t]*)?` + // a literal folder to start from
    String.raw`((?:[A-Za-z_][A-Za-z0-9_]*=${VALUE}(?:[ \t]+|[ \t]*\\\n[ \t]*))*)` + // NAME=literal …, possibly continued
    String.raw`node[ \t]+(?:-e|--eval)[ \t]+'([^']*)'\s*$`, // the script, single-quoted so the shell leaves it alone
);
/** Variables that change what runs rather than what it reads. */
const LOADS_CODE = /^(?:LD_[A-Z_]*|DYLD_[A-Z_]*|NODE_OPTIONS|NODE_PATH|PATH|BASH_ENV|ENV|IFS)=/;
/** What a script uses to run another program, delete or evaluate text; such a script is not "just a query" and stays an ask. */
const REACHES_OUT = /child_process|\b(?:exec|execSync|execFile|execFileSync|spawn|spawnSync|fork)\b|\b(?:rm|rmSync|rmdir|rmdirSync|unlink|unlinkSync)\b|\beval\b|new\s+Function|\bimport\s*\(|process\.binding|process\.dlopen/;

/** True for `[cd <dir>] [NAME=literal …] node -e '<script>'` whose script does not reach out to run or delete anything. */
export function isPlainNodeEval(command: string): boolean {
  const m = SHAPE.exec(command.trim());
  if (!m) return false;
  const assignments = (m[1] ?? "").split(/\s+|\\\n/).filter(Boolean);
  return !assignments.some((a) => LOADS_CODE.test(a)) && !REACHES_OUT.test(m[2] ?? "");
}

// omp loads every file in this directory as an extension and refuses one without a factory; this module is only a library for em-safety.ts.
export default function guardNode(): void {}

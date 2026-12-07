// `cat >> file <<'EOF' … EOF` writes text; the shell never runs it. dcg still scans that text and asks about an `rm -rf` that only
// appears inside a test or a document being written. This drops the body of such a heredoc, so dcg can be asked again about what
// the command does run. Only a quoted delimiter qualifies (an unquoted one expands `$(…)` in the body, which does run), and the
// `cat > file` header and everything outside the body are kept, so they are judged as before.

const HEADER = /\bcat[ \t]+>>?[ \t]*[^\s;&|<>$`'"()\\]+[ \t]+<<(-?)[ \t]*'([A-Za-z_][A-Za-z0-9_]*)'[ \t]*$/;

/** `command` without the body of each `cat > file <<'TAG'` heredoc; the same string when there is none. */
export function withoutDataHeredocs(command: string): string {
  const lines = command.split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    out.push(line);
    const m = HEADER.exec(line);
    if (!m) continue;
    const tabs = m[1] === "-";
    let end = -1;
    for (let j = i + 1; j < lines.length; j++) {
      if ((tabs ? lines[j]!.replace(/^\t+/, "") : lines[j]) === m[2]) {
        end = j;
        break;
      }
    }
    if (end === -1) continue; // no terminator: the shell would run on, so nothing here is known to be data
    out.push(lines[end]!);
    i = end;
  }
  return out.join("\n");
}

/** The rules dcg raises when text in a heredoc body looks like a shell substitution it cannot parse, which a body alone often does not. */
export const UNPARSED_HEREDOC_RULE = /^heredoc\.posix:(?:substitution-unverified|process-substitution)$/;

const ANY_OP = /(?<!<)<<(?!<)-?[ \t]*['"\\]?[A-Za-z_]/g;
const QUOTED_OP = /(?<!<)<<(?!<)(-?)[ \t]*(?:'([A-Za-z_]\w*)'|"([A-Za-z_]\w*)")/g;

export interface HeredocSplit {
  /** What the shell runs: the command with every heredoc body removed. */
  shell: string;
  /** Each heredoc with its header line and terminator, as a command of its own. */
  heredocs: string[];
}

/**
 * dcg sometimes cannot parse a heredoc body that is followed by more shell (a "```" in a Python string is enough), although the
 * same body alone is fine. Splitting the command into what the shell runs and each body on its own lets dcg judge both. Null
 * unless every heredoc has a quoted delimiter and a terminator, sits alone on its line, and is not inside a quoted string.
 */
export function splitQuotedHeredocs(command: string): HeredocSplit | null {
  const lines = command.split("\n");
  const shell: string[] = [];
  const heredocs: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    shell.push(line);
    const any = [...line.matchAll(ANY_OP)];
    if (any.length === 0) continue;
    const quoted = [...line.matchAll(QUOTED_OP)];
    if (any.length !== 1 || quoted.length !== 1) return null;
    const m = quoted[0]!;
    if (((line.slice(0, m.index).match(/['"]/g) ?? []).length & 1) === 1) return null;
    const tag = m[2] ?? m[3];
    let end = -1;
    for (let j = i + 1; j < lines.length; j++) {
      if ((m[1] === "-" ? lines[j]!.replace(/^\t+/, "") : lines[j]) === tag) {
        end = j;
        break;
      }
    }
    if (end === -1) return null;
    heredocs.push(lines.slice(i, end + 1).join("\n"));
    shell.push(lines[end]!);
    i = end;
  }
  return heredocs.length > 0 ? { shell: shell.join("\n"), heredocs } : null;
}

const INTERPRETER = /^(?:python3?(?:\.\d+)?|node|bun|deno)$/;

/**
 * A quoted heredoc fed to python, node, bun or deno is text for that interpreter, where a backtick or a backslash is no shell
 * syntax; dcg still reads the body as shell and may give up on it ("did not complete within the analysis budget": a lone "\)" is
 * enough). This is `piece` (a header line, the body and the terminator) with each backtick and backslash in the body made a plain
 * character so dcg can read the rest, or null when the command is anything else (bash, perl and ruby run backticks) or the body
 * has neither. The header stays as it is: the shell does run backticks there.
 */
export function withPlainBody(piece: string): string | null {
  const nl = piece.indexOf("\n");
  if (nl === -1 || !/[`\\]/.test(piece.slice(nl))) return null;
  const header = piece.slice(0, nl);
  const op = header.search(/<</);
  const segment = (op === -1 ? header : header.slice(0, op)).split(/;|&&|\|\||\||\(/).pop() ?? "";
  const words = segment.trim().split(/\s+/);
  while (words.length > 0 && /^[A-Za-z_]\w*=/.test(words[0]!)) words.shift();
  const program = words[0]?.split("/").pop() ?? "";
  return INTERPRETER.test(program) ? header + piece.slice(nl).replace(/[`\\]/g, "_") : null;
}

// omp loads every file in this directory as an extension and refuses one without a factory; this module is only a library for em-safety.ts.
export default function guardHeredoc(): void {}

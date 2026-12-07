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

// omp loads every file in this directory as an extension and refuses one without a factory; this module is only a library for em-safety.ts.
export default function guardHeredoc(): void {}

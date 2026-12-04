// What a file-changing tool call did, as diff lines for the transcript. A line starting "+" was added,
// "-" removed, "@" names a file or an edit operation. omp's edit sends hashline operations (it never
// carries the removed text), its write the whole file; Claude Code's Edit sends old and new strings.
// omp's edit *result* does carry the real change, with context and line numbers (`editResultDiff`).

export const MAX_DIFF_CHARS = 6000;
const MAX_LINES = 200;

type Args = Record<string, unknown>;
const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);
const lines = (s: string) => s.replace(/\n$/, "").split("\n");

function added(path: string, content: string): string[] {
  const body = lines(content);
  return [`@ ${path} (${body.length} line${body.length === 1 ? "" : "s"})`, ...body.map((l) => `+${l}`)];
}

function replaced(path: string, from: string, to: string): string[] {
  return [`@ ${path}`, ...lines(from).map((l) => `-${l}`), ...lines(to).map((l) => `+${l}`)];
}

/** omp hashline input: `[path#TAG]` opens a file, `PUT 13.=19:` style lines name an operation, `+text` lines are new content. */
function hashline(input: string): { paths: string[]; out: string[] } {
  const paths: string[] = [];
  const out: string[] = [];
  for (const line of input.split("\n")) {
    const file = /^\[(.+?)(?:#[0-9A-Za-z]{4})?\]$/.exec(line);
    if (file) {
      paths.push(file[1]!);
      out.push(`@ ${file[1]}`);
    } else if (line.startsWith("+")) out.push(line);
    else if (/^(PUT|CUT|REM|MV)\b/.test(line)) out.push(`@@ ${line.replace(/:$/, "")}`);
  }
  return { paths, out };
}

function cap(out: string[]): string {
  const shown = out.slice(0, MAX_LINES);
  let text = shown.join("\n");
  if (text.length > MAX_DIFF_CHARS) text = text.slice(0, MAX_DIFF_CHARS).replace(/\n[^\n]*$/, "");
  const rest = out.length - text.split("\n").length;
  return rest > 0 ? `${text}\n@ … ${rest} more line${rest === 1 ? "" : "s"}` : text;
}

/** One row of omp's numbered diff: ` 12|context`, `-12|removed`, `+13|added`. */
const NUMBERED = /^([ +-])\s*(\d+)\|(.*)$/;

function numbered(path: string, diff: string): string[] {
  const out = [`@ ${path}`];
  let inChange = false;
  for (const row of diff.split("\n")) {
    const m = NUMBERED.exec(row);
    const sign = m?.[1];
    if (sign !== "+" && sign !== "-") {
      inChange = false; // context, a gap or a blank row ends the run of changes
      continue;
    }
    if (!inChange) out.push(`@@ line ${m![2]}`);
    inChange = true;
    out.push(`${sign}${m![3]}`);
  }
  return out.length > 1 ? out : [];
}

/** What an omp edit changed, from the tool result's `details` (`perFileResults` when it touched several files): removed and added lines, grouped by where they sit. */
export function editResultDiff(details: unknown): { summary: string; diff: string } | null {
  const d = (details ?? {}) as Args;
  const per = Array.isArray(d.perFileResults) ? (d.perFileResults as Args[]) : [{ path: d.path, diff: d.diff }];
  const files = per.flatMap((f) => (str(f.path) && str(f.diff) ? numbered(str(f.path)!, str(f.diff)!) : []));
  if (!files.length) return null;
  const count = (sign: string) => files.filter((l) => l[0] === sign).length;
  const paths = per.map((f) => str(f.path)).filter((x): x is string => !!x);
  return { summary: `edit applied: ${paths.join(", ")} (+${count("+")} −${count("-")})`, diff: cap(files) };
}

/** A one-line summary and the diff of a file-changing tool call; null for any other tool or arguments it cannot read. */
export function toolDiff(tool: string, args: Args): { summary: string; diff: string } | null {
  const path = str(args.file_path) ?? str(args.path);
  const done = (summary: string, out: string[]) => (out.length ? { summary, diff: cap(out) } : null);
  switch (tool.toLowerCase()) {
    case "write":
      return path && str(args.content) !== undefined ? done(`${tool}: ${path}`, added(path, str(args.content)!)) : null;
    case "edit": {
      const input = str(args.input);
      if (input !== undefined) {
        const { paths, out } = hashline(input);
        return paths.length ? done(`${tool}: ${paths.join(", ")}`, out) : null;
      }
      const [from, to] = [str(args.old_string), str(args.new_string)];
      return path && from !== undefined && to !== undefined ? done(`${tool}: ${path}`, replaced(path, from, to)) : null;
    }
    case "multiedit": {
      const edits = Array.isArray(args.edits) ? (args.edits as Args[]) : [];
      const out = edits.flatMap((e) => (path && str(e.old_string) !== undefined && str(e.new_string) !== undefined ? replaced(path, str(e.old_string)!, str(e.new_string)!) : []));
      return done(`${tool}: ${path ?? ""}`, out);
    }
    default:
      return null;
  }
}

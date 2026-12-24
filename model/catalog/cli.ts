// `em` commands from their own --help text, so the catalog follows the installed binary. Flags are all optional; a
// positional is required when clap writes it <X> and optional when it writes [X].

import { dangerOf, tidy, type Arg, type Entry } from "./entry.ts";

export interface Help {
  desc: string;
  commands: { name: string; desc: string }[];
  args: Arg[];
}

/** The lines under "Name:" up to the next blank line. */
function section(text: string, name: string): string[] {
  const lines = text.split("\n");
  const at = lines.findIndex((l) => l === `${name}:`);
  if (at < 0) return [];
  const end = lines.findIndex((l, i) => i > at && l.trim() === "");
  return lines.slice(at + 1, end < 0 ? undefined : end);
}

export function parseHelp(text: string): Help {
  const commands = section(text, "Commands").flatMap((l) => {
    const m = /^ {2}(\S+)\s{2,}(.*)$/.exec(l) ?? /^ {2}(\S+)\s*$/.exec(l);
    return m && m[1] !== "help" ? [{ name: m[1]!, desc: tidy(m[2] ?? "") }] : [];
  });
  const positional = section(text, "Arguments").flatMap((l) => {
    const m = /^ {2}([<[])([A-Za-z0-9_-]+)/.exec(l);
    return m ? [{ name: m[2]!.toLowerCase(), optional: m[1] === "[" }] : [];
  });
  const flags = section(text, "Options").flatMap((l) => {
    const m = /^\s+(?:-\w, )?--([a-z0-9-]+)/.exec(l);
    return m && m[1] !== "help" && m[1] !== "version" ? [{ name: m[1]!, optional: true }] : [];
  });
  return { desc: tidy(text.split("\n")[0] ?? ""), commands, args: [...positional, ...flags] };
}

/** Walks `em` through `run`, which returns a command's --help text (null when it fails), down to the leaf commands. */
export async function cliEntries(run: (path: string[]) => Promise<string | null>, maxDepth = 3): Promise<Entry[]> {
  const out: Entry[] = [];
  const walk = async (path: string[], desc: string): Promise<void> => {
    const text = await run(path);
    if (text === null) return;
    const help = parseHelp(text);
    if (help.commands.length > 0 && path.length < maxDepth) {
      await Promise.all(help.commands.map((c) => walk([...path, c.name], c.desc)));
      return;
    }
    out.push({ id: `em ${path.join(" ")}`, kind: "cli", desc: desc || help.desc, args: help.args, danger: dangerOf("cli", null, path[0]!), source: "em --help" });
  };
  const top = await run([]);
  if (top === null) return [];
  await Promise.all(parseHelp(top).commands.map((c) => walk([c.name], c.desc)));
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

// bun model/catalog/build.ts [--skills <dir>]... [--no-cli] [--out <file>]
// Writes the catalog the steward model is trained on and prompted with. Exits 1 when a route in mobile/ is neither
// described nor excused, or a described route is gone, so the catalog cannot silently fall behind the code.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { cliEntries } from "./cli.ts";
import { CURATED, IGNORED } from "./curated.ts";
import type { Entry } from "./entry.ts";
import { codeRoutes, documentedRoutes, stale, undocumented } from "./routes.ts";
import { parseSkill } from "./skills.ts";

const root = resolve(import.meta.dir, "../..");
const args = process.argv.slice(2);
const flag = (name: string): string[] => args.flatMap((a, i) => (a === name ? [args[i + 1] ?? ""] : []));
const out = flag("--out")[0] ?? join(root, "model/out/catalog.json");
const skillDirs = [join(root, "skills"), join(homedir(), ".gemini/antigravity-cli/skills"), ...flag("--skills")];

async function help(path: string[]): Promise<string | null> {
  const p = Bun.spawn(["em", ...path, "--help"], { stdout: "pipe", stderr: "ignore" });
  const text = await new Response(p.stdout).text();
  return (await p.exited) === 0 ? text : null;
}

function skills(): Entry[] {
  const seen = new Map<string, Entry>();
  for (const dir of skillDirs.filter(existsSync)) {
    for (const d of readdirSync(dir)) {
      const file = join(dir, d, "SKILL.md");
      const e = existsSync(file) ? parseSkill(readFileSync(file, "utf8"), file) : null;
      if (e && !seen.has(e.id)) seen.set(e.id, e);
    }
  }
  return [...seen.values()];
}

const files = readdirSync(join(root, "mobile")).filter((f) => f.endsWith(".ts"));
const read = (f: string): string => readFileSync(join(root, "mobile", f), "utf8");
const documented = files.flatMap((f) => documentedRoutes(read(f), `mobile/${f}`));
const code = files.flatMap((f) => codeRoutes(read(f)));

// A route with several headers (one per query form) keeps the first and gains the others' argument names.
const byId = new Map<string, Entry>();
for (const e of documented) {
  const first = byId.get(e.id);
  if (!first) byId.set(e.id, e);
  else first.args.push(...e.args.filter((a) => !first.args.some((b) => b.name === a.name)));
}
// A curated line beats a header for the same route: it is there because the header read badly on its own.
for (const e of CURATED) byId.set(e.id, e);
const api = [...byId.values()];
const missing = undocumented(code, api, Object.keys(IGNORED));
const gone = stale(code, api, (f) => (f.startsWith("mobile/") && files.includes(f.slice(7)) ? read(f.slice(7)) : null));
const entries = [...api, ...(args.includes("--no-cli") ? [] : await cliEntries(help)), ...skills()];

const duplicate = entries.map((e) => e.id).filter((id, i, all) => all.indexOf(id) !== i);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(entries.sort((a, b) => a.id.localeCompare(b.id)), null, 1)}\n`);

const count = (k: Entry["kind"]): number => entries.filter((e) => e.kind === k).length;
console.log(`${entries.length} entries (${count("api")} api, ${count("cli")} cli, ${count("skill")} skill), ${entries.filter((e) => e.danger === "confirm").length} need confirmation -> ${out}`);
for (const [label, list] of [["not described or excused in curated.ts", missing], ["described but gone from the code", gone.map((e) => `${e.id} (${e.source})`)], ["duplicate ids", duplicate]] as const) {
  if (list.length > 0) console.error(`${label}:\n${list.map((l) => `  ${l}`).join("\n")}`);
}
process.exit(missing.length + gone.length + duplicate.length > 0 ? 1 : 0);

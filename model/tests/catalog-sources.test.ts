import { describe, expect, test } from "bun:test";
import { cliEntries, parseHelp } from "../catalog/cli.ts";
import { dangerOf } from "../catalog/entry.ts";
import { parseSkill } from "../catalog/skills.ts";

const TOP = `Workspace tool

Usage: em [OPTIONS] <COMMAND>

Commands:
  security-scan  Regex SAST scan
  routine        Run routines
  help           Print this message

Options:
  -h, --help  Print help
`;
const ROUTINE = `Run routines

Usage: em routine <COMMAND>

Commands:
  run   Run one routine now
  help  Print this message
`;
const RUN = `Run one routine now

Usage: em routine run [OPTIONS] <NAME> [FILE]

Arguments:
  <NAME>  routine name
  [FILE]  yaml path

Options:
  -d, --dry-run       show steps only
      --hold <HOLD>   pause for a while
  -h, --help          Print help
`;
const SCAN = `Regex SAST scan

Usage: em security-scan [PATH]

Arguments:
  [PATH]  folder

Options:
  -r, --root <ROOT>  project root
  -h, --help         Print help
`;

describe("parseHelp", () => {
  test("lists commands without help, and arguments with flags", () => {
    expect(parseHelp(TOP).commands.map((c) => c.name)).toEqual(["security-scan", "routine"]);
    expect(parseHelp(RUN).args).toEqual([
      { name: "name", optional: false },
      { name: "file", optional: true },
      { name: "dry-run", optional: true },
      { name: "hold", optional: true },
    ]);
  });
});

describe("cliEntries", () => {
  const pages: Record<string, string> = { "": TOP, "security-scan": SCAN, routine: ROUTINE, "routine run": RUN };
  const run = async (path: string[]) => pages[path.join(" ")] ?? null;

  test("descends to leaf commands and takes their text from the parent's list", async () => {
    const es = await cliEntries(run);
    expect(es.map((e) => e.id)).toEqual(["em routine run", "em security-scan"]);
    expect(es[0]?.desc).toBe("Run one routine now");
  });

  test("an unreadable command is skipped, not fatal", async () => {
    expect((await cliEntries(async (p) => (p[0] === "routine" ? null : (pages[p.join(" ")] ?? null)))).map((e) => e.id)).toEqual(["em security-scan"]);
  });
});

describe("parseSkill", () => {
  test("reads quoted and folded descriptions", () => {
    expect(parseSkill('---\nname: a\ndescription: "Draws a diagram."\n---\nbody', "s")?.desc).toBe("Draws a diagram.");
    expect(parseSkill("---\nname: b\ndescription: Scans code\n  for secrets.\n---\n", "s")?.desc).toBe("Scans code for secrets.");
    expect(parseSkill("---\nname: c\ndescription: >\n  Folded\n  text.\n---\n", "s")?.desc).toBe("Folded text.");
  });

  test("a file without a name or description is no skill", () => {
    expect(parseSkill("---\nname: a\n---\n", "s")).toBeNull();
    expect(parseSkill("no front matter", "s")).toBeNull();
  });
});

describe("dangerOf", () => {
  test("reads are safe, changes and unlisted commands are confirmed", () => {
    expect(dangerOf("api", "GET", "/api/x")).toBe("safe");
    expect(dangerOf("api", "POST", "/api/x")).toBe("confirm");
    expect(dangerOf("cli", null, "security-scan")).toBe("safe");
    expect(dangerOf("cli", null, "release")).toBe("confirm");
    expect(dangerOf("skill", null, "archify")).toBe("safe");
  });
});

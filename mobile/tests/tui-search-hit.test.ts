import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { paneItems } from "../tui/views.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const rex = { paneId: "rx:a1b2c3", agent: "omp", name: null, cwd: "/w/em-pi", target: "rx:a1b2c3", status: "idle", pinnedAt: null, watching: false, lastChange: 0, runStart: null, lastPrompt: "fix it", lastReply: "Done.", preview: "", git: null, context: null, totals: null } as unknown as Pane;
const rows = (p: Pane, q: string, on = false) => paneItems([p], 0, 20, 100, false, q).map(plain);

describe("Why a pane matched the search", () => {
  test("a word only the rex pane's screen holds is shown in its line", () => {
    const out = rows({ ...rex, preview: "build ok\nERROR: webpack failed on step 3\nexiting" }, "webpack");
    expect(out.some((l) => l.includes("On the screen: build ok ERROR: webpack failed on step 3 exiting"))).toBe(true);
  });

  test("a word the card already shows, or no search, adds no row", () => {
    const p = { ...rex, preview: "webpack failed" };
    expect(rows(p, "fix").some((l) => l.includes("On the screen"))).toBe(false);
    expect(rows(p, "").some((l) => l.includes("On the screen"))).toBe(false);
  });

  test("the whole last reply is looked in and says so, in any case, also on the selected card", () => {
    const long = `${"x ".repeat(80)}Needle ${"y ".repeat(80)}`;
    const out = rows({ ...rex, lastReply: "Done.", lastReplyMd: long } as Pane, "needle", true);
    const row = out.find((l) => l.includes("In the reply:"))!;
    expect(row).toContain("Needle");
    expect(row.startsWith("│")).toBe(true);
  });
});

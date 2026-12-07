import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { applyForm, readForm } from "../web/src/routineYaml.ts";

const SAMPLE = `# keep this comment
name: nightly
cwd: /tmp
schedule:
  days: [mon, tue]
  windows: ["09:00-12:00"]   # morning only
  repeat: 2h
steps:
  - id: build
    timeout: 10m
    run: [make]
  - id: ask
    gate:
      title: ok?
      timeout: 1h
  - {id: quick, run: [echo, hi]}
`;

describe("routine form", () => {
  test("reads the schedule and each step's timeout, a gate's from the gate", () => {
    expect(readForm(SAMPLE)).toEqual({
      days: ["mon", "tue"], windows: ["09:00-12:00"], repeat: "2h",
      steps: [{ id: "build", gate: false, timeout: "10m" }, { id: "ask", gate: true, timeout: "1h" }, { id: "quick", gate: false, timeout: "" }],
    });
  });

  test("a form read from a text and applied back leaves the text exactly as it was", () => {
    expect(applyForm(SAMPLE, readForm(SAMPLE)!)).toBe(SAMPLE);
  });

  test("changing one value touches that value only: comments and the other lines stay", () => {
    const f = readForm(SAMPLE)!;
    const out = applyForm(SAMPLE, { ...f, repeat: "30m", days: [...f.days, "fri"], steps: f.steps.map((s) => (s.id === "quick" ? { ...s, timeout: "5m" } : s.id === "ask" ? { ...s, timeout: "2h" } : s)) });
    expect(out).toContain("# keep this comment");
    expect(out).toContain('windows: ["09:00-12:00"] # morning only');
    expect(out).toContain("repeat: 30m");
    expect(out).toContain("days: [mon, tue, fri]");
    expect(out).toContain("timeout: 10m");
    expect(out).toMatch(/gate:\n\s+title: ok\?\n\s+timeout: 2h/);
    expect(readForm(out)!.steps.find((s) => s.id === "quick")!.timeout).toBe("5m");
  });

  test("a routine with no schedule gets one above its steps; clearing every field takes it out again", () => {
    const plain = "name: p\nsteps:\n  - id: a\n    run: [echo]\n";
    const added = applyForm(plain, { ...readForm(plain)!, days: ["sun", "mon"], windows: ["09:00-10:00"], repeat: "1h" });
    expect(added).toBe('name: p\nschedule:\n  days: [mon, sun]\n  windows: ["09:00-10:00"]\n  repeat: 1h\nsteps:\n  - id: a\n    run: [echo]\n');
    expect(applyForm(added, { ...readForm(added)!, days: [], windows: [], repeat: "" })).toBe(plain);
  });

  test("a number typed in a field stays text, so em reads it as a string", () => {
    const out = applyForm("name: p\nsteps: []\n", { days: [], windows: [], repeat: "2", steps: [] });
    expect(out).toContain('repeat: "2"');
    expect(readForm(out)!.repeat).toBe("2");
  });

  test("text that is not valid YAML is left alone and gives no form", () => {
    expect(readForm("name: [oops\n")).toBeNull();
    expect(applyForm("name: [oops\n", { days: ["mon"], windows: [], repeat: "", steps: [] })).toBe("name: [oops\n");
  });

  test("em's own examples survive a round trip unchanged", () => {
    const dir = join(import.meta.dir, "../../..", "em", "rust-core", "src", "routine", "examples");
    let files: string[] = [];
    try { files = readdirSync(dir).filter((f) => f.endsWith(".yml")); } catch { return; } // the em checkout is not beside this one
    for (const f of files) {
      const t = readFileSync(join(dir, f), "utf8");
      expect(applyForm(t, readForm(t)!)).toBe(t);
    }
  });
});

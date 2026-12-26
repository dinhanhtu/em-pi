import { describe, expect, test } from "bun:test";
import { jobsOnScreen } from "../pane-jobs.ts";

const screen = (rows: string[]) => ["old output", "", "  \uf129 waiting on 1 job", ...rows, "", "  2026-12-26 13:48:49  Δ 1m12s", "", "  Waiting for gradings", "", " high Sonnet 5.6  main"].join("\n");
const ROW = "\u{f1d1a} \u27e8bash\u27e9 v3 gradings · 25 remaining v3full-1                  done 4 /25  19m53s";

describe("jobsOnScreen", () => {
  test("reads a background job's kind, label, progress and elapsed time", () => {
    const [job] = jobsOnScreen(screen([ROW, "  gradings comple… ░░░░░▒▒▒▒ 4/25"]));
    expect(job).toEqual({ kind: "bash", label: "v3 gradings · 25 remaining v3full-1", done: 4, total: 25, elapsed: "19m53s" });
  });
  test("takes the count from the bar line under a job that does not print one", () => {
    const row = "\u27e8task\u27e9 reviewer                      3m02s";
    expect(jobsOnScreen(screen([row, "  reviewing ▒▒▒▒░░ 2/6"]))[0]).toEqual({ kind: "task", label: "reviewer", done: 2, total: 6, elapsed: "3m02s" });
  });
  test("a job with no count has none, and each row of several is its own job", () => {
    const rows = ["\u27e8bash\u27e9 build  12s", "\u27e8eval\u27e9 probe  1h02m03s"];
    expect(jobsOnScreen(screen(rows)).map((j) => [j.kind, j.label, j.done, j.elapsed])).toEqual([["bash", "build", null, "12s"], ["eval", "probe", null, "1h02m03s"]]);
  });
  test("an elapsed time that has dropped its smaller units still reads", () => {
    const row = (e: string) => `\u27e8bash\u27e9 grade  done 14 /25  ${e}`;
    expect(["1h", "1h2m", "5m", "1h2m3s"].map((e) => jobsOnScreen(screen([row(e)]))[0]!.elapsed)).toEqual(["1h", "1h2m", "5m", "1h2m3s"]);
  });
  test("no header, or one far up in scrollback, means no jobs", () => {
    expect(jobsOnScreen("just output\n⟨bash⟩ x  1s")).toEqual([]);
    const far = screen([ROW]).split("\n");
    expect(jobsOnScreen([...far, ...Array.from({ length: 20 }, (_, i) => `line ${i}`)].join("\n"))).toEqual([]);
  });
});

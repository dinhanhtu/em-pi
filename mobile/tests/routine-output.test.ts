import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleRoutines } from "../routine-routes.ts";
import { MAX_OUTPUT_CHARS, runOutput } from "../routine-output.ts";

const tmp = mkdtempSync(join(tmpdir(), "em-routine-output-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));
const old = process.env.EM_ROUTINES_STATE;
afterAll(() => (old === undefined ? delete process.env.EM_ROUTINES_STATE : (process.env.EM_ROUTINES_STATE = old)));

function put(routine: string, file: string, steps: object) {
  mkdirSync(join(tmp, "runs", routine), { recursive: true });
  writeFileSync(join(tmp, "runs", routine, `${file}.json`), JSON.stringify({ routine, steps }));
}

describe("what a run's steps printed", () => {
  test("only steps with output, in the order they ran; objects print as JSON, answers follow the output", () => {
    put("daily", "2026-12-06", {
      b: { status: "ok", started: "2026-12-06T10:00:02Z", out: "second\n" },
      a: { status: "ok", started: "2026-12-06T10:00:01Z", out: { n: 1 } },
      quiet: { status: "ok", started: "2026-12-06T10:00:03Z" },
      gate: { status: "ok", started: "2026-12-06T10:00:04Z", text: "yes, ship it" },
    });
    expect(runOutput("daily", "2026-12-06", tmp)!.map((s) => [s.id, s.text])).toEqual([["a", '{\n  "n": 1\n}'], ["b", "second"], ["gate", "yes, ship it"]]);
  });

  test("a long output keeps its end and says so", () => {
    put("daily", "long", { a: { status: "ok", out: "x".repeat(MAX_OUTPUT_CHARS) + "THE END" } });
    const [s] = runOutput("daily", "long", tmp)!;
    expect(s!.truncated).toBe(true);
    expect(s!.text.length).toBe(MAX_OUTPUT_CHARS);
    expect(s!.text.endsWith("THE END")).toBe(true);
  });

  test("a loop run's key is found under the engine's file name (# becomes _)", () => {
    put("loop", "2026-12-06_3", { a: { status: "ok", out: "task 3" } });
    expect(runOutput("loop", "2026-12-06#3", tmp)![0]!.text).toBe("task 3");
  });

  test("names that could leave the runs folder, and unknown runs, give nothing", () => {
    put("daily", "ok", { a: { status: "ok", out: "x" } });
    expect(runOutput("../daily", "ok", tmp)).toBeNull();
    expect(runOutput("daily", "../ok", tmp)).toBeNull();
    expect(runOutput("daily", "nope", tmp)).toBeNull();
  });

  test("the route needs the write token and answers 404 for an unknown run", async () => {
    process.env.EM_ROUTINES_STATE = tmp;
    put("daily", "r1", { a: { status: "ok", out: "hello" } });
    const call = (key: string, auth = "Bearer tok") => handleRoutines(new Request(`http://x/api/routines/daily/output?key=${key}`, { headers: { authorization: auth } }), new URL(`http://x/api/routines/daily/output?key=${key}`), "tok").then((r) => r!);
    const ok = await call("r1");
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as { steps: { text: string }[] }).steps[0]!.text).toBe("hello");
    expect((await call("zzz")).status).toBe(404);
    expect((await call("r1", "Bearer wrong")).status).toBeGreaterThanOrEqual(401);
  });
});

import { afterAll, describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleRoutines } from "../routine-routes.ts";
import { knownRoutines, parseKnown } from "../routine-known.ts";

const tmp = mkdtempSync(join(tmpdir(), "em-routine-known-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

let n = 0;
// Each test gets its own fake `em` (the list is cached per binary), counting how often it is asked.
const fakeEm = (json: string, exit = 0) => {
  const bin = join(tmp, `em${n++}`);
  writeFileSync(bin, `#!/bin/sh\necho x >> ${bin}.count\ncat <<'EOF'\n${json}\nEOF\nexit ${exit}\n`);
  chmodSync(bin, 0o755);
  return bin;
};
const asked = (bin: string) => { try { return Bun.file(`${bin}.count`).text(); } catch { return Promise.resolve(""); } };

const LIST = JSON.stringify({
  routines: [{ name: "jira-triage", description: "Tickets", days: ["mon"], windows: ["09:00-12:00"], repeat: "2h", steps: 2, cwd: "/code/shop/api", project: "/code/shop", next: "2026-12-21T09:00:00+08:00", loop: { tasks: null, from: "em tasks --json", max: 3, until: "2026-12-21T19:00:00+08:00", pass: 1, over: null }, plan: [{ id: "work", kind: "run", what: "omp -p x", timeout: "45m", retries: 1, steps: [{ id: "in", kind: "sh", what: "echo", timeout: null }] }, { id: 7 }, { id: "bad" }], paused: { until: "2026-12-20T00:00:00+08:00" } }, { name: "../evil", steps: 1 }],
  errors: [{ file: "/x/bad.yml", error: "step 1: nope" }],
  projects: ["/code/shop", 7],
});

describe("routines `em` knows", () => {
  test("a valid list is read; a name that is not a plain routine name is dropped", () => {
    const k = parseKnown(LIST)!;
    expect(k.routines.map((r) => r.name)).toEqual(["jira-triage"]);
    expect(k.routines[0]).toMatchObject({ repeat: "2h", windows: ["09:00-12:00"] });
    expect(k.routines[0]!.next).toBe("2026-12-21T09:00:00+08:00");
    expect(k.routines[0]!.loop).toEqual({ tasks: null, from: "em tasks --json", max: 3, until: "2026-12-21T19:00:00+08:00", pass: 1, over: null });
    expect(k.routines[0]!.plan).toEqual([{ id: "work", kind: "run", what: "omp -p x", timeout: "45m", retries: 1, steps: [{ id: "in", kind: "sh", what: "echo", timeout: null }] }]);
    expect(parseKnown(JSON.stringify({ routines: [{ name: "a", plan: "x" }] }))!.routines[0]!.plan).toEqual([]);
    expect(parseKnown(JSON.stringify({ routines: [{ name: "a" }, { name: "b", loop: "x" }] }))!.routines.map((r) => r.loop)).toEqual([null, null]);
    expect(k.routines[0]!.paused).toEqual({ until: "2026-12-20T00:00:00+08:00" });
    expect(parseKnown(JSON.stringify({ routines: [{ name: "a" }, { name: "b", paused: { until: null } }] }))!.routines.map((r) => r.paused)).toEqual([null, { until: null }]);
    expect(k.errors).toEqual([{ file: "/x/bad.yml", error: "step 1: nope" }]);
    expect(k.projects).toEqual(["/code/shop"]);
    expect(k.routines[0]).toMatchObject({ cwd: "/code/shop/api", project: "/code/shop" });
    expect(parseKnown(JSON.stringify({ routines: [{ name: "a", cwd: null, project: null }] }))!.routines[0]).toMatchObject({ cwd: null, project: null });
    expect(parseKnown(JSON.stringify({ routines: [{ name: "a", waiting: "waiting for wifi Office" }, { name: "b", waiting: null }, { name: "c", waiting: 5 }] }))!.routines.map((r) => r.waiting)).toEqual(["waiting for wifi Office", null, null]);
    expect(parseKnown("not json")).toBeNull();
    expect(parseKnown("{}")).toBeNull();
  });

  test("the list is asked for once within its time, and again after it", async () => {
    const bin = fakeEm(LIST);
    process.env.EM_ROUTINE_BIN = bin;
    expect((await knownRoutines(1_000)).routines).toHaveLength(1);
    await knownRoutines(10_000);
    expect((await asked(bin)).trim().split("\n")).toHaveLength(1);
    await knownRoutines(1_000 + 31_000);
    expect((await asked(bin)).trim().split("\n")).toHaveLength(2);
  });

  test("an em that is missing or fails is an empty list, not an error for the screen", async () => {
    process.env.EM_ROUTINE_BIN = join(tmp, "no-such-em");
    expect(await knownRoutines()).toEqual({ routines: [], errors: [], projects: [] });
    process.env.EM_ROUTINE_BIN = fakeEm("garbage", 1);
    expect(await knownRoutines()).toEqual({ routines: [], errors: [], projects: [] });
  });

  test("GET /api/routines carries the known routines and the files that failed", async () => {
    process.env.EM_ROUTINES_STATE = join(tmp, "state");
    process.env.EM_ROUTINE_BIN = fakeEm(LIST);
    const res = await handleRoutines(new Request("http://x/api/routines", { headers: { authorization: "Bearer t" } }), new URL("http://x/api/routines"), "t");
    const body = await res!.json() as { runs: unknown[]; known: { name: string }[]; bad: { file: string }[] };
    expect(body.runs).toEqual([]);
    expect(body.known.map((k) => k.name)).toEqual(["jira-triage"]);
    expect(body.bad[0]!.file).toBe("/x/bad.yml");
  });
});

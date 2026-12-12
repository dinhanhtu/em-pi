// A stop tap while em's binary is gone (a cargo rebuild replaces it for minutes) must not die with a spawn error: the tick
// working on the run is still alive and polls the engine's stop-request file, so the tap asks it there.

import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleRoutines } from "../routine-routes.ts";

const tmp = mkdtempSync(join(tmpdir(), "em-routine-stop-fallback-"));
const oldState = process.env.EM_ROUTINES_STATE;
const oldBin = process.env.EM_ROUTINE_BIN;
process.env.EM_ROUTINES_STATE = tmp;
process.env.EM_ROUTINE_BIN = join(tmp, "no-such-em");
afterAll(() => {
  rmSync(tmp, { recursive: true, force: true });
  if (oldState === undefined) delete process.env.EM_ROUTINES_STATE;
  else process.env.EM_ROUTINES_STATE = oldState;
  if (oldBin === undefined) delete process.env.EM_ROUTINE_BIN;
  else process.env.EM_ROUTINE_BIN = oldBin;
});

mkdirSync(join(tmp, "runs", "r"), { recursive: true });
writeFileSync(
  join(tmp, "runs", "r", "2026-12-12.json"),
  JSON.stringify({ routine: "r", key: "2026-12-12", manual: false, started: "2026-12-12T10:27:00+08:00", status: "running", steps: {} }),
);
const stopFile = join(tmp, "stops", "r");
const lockFile = join(tmp, "locks", "r.lock");

const stop = async () => {
  const res = await handleRoutines(
    new Request("http://x/api/routines/r/stop", { method: "POST", headers: { authorization: "Bearer tok" } }),
    new URL("http://x/api/routines/r/stop"),
    "tok",
  );
  return { status: res?.status ?? 404, body: (await res?.json()) as { ok: boolean; note?: string; error?: string } };
};

describe("a stop while em's binary cannot run", () => {
  test("a live tick is asked through the engine's stop file, and the tap hears what happened", async () => {
    mkdirSync(join(tmp, "locks"), { recursive: true });
    writeFileSync(lockFile, String(process.pid));
    const { status, body } = await stop();
    expect(status).toBe(200);
    expect(body).toEqual({ ok: true, note: "r: asked the running tick to stop (em's binary could not run)" });
    expect(readFileSync(stopFile, "utf8")).toBe("1");
  });

  test("a run-now during the same rebuild says it never started instead of doing nothing silently", async () => {
    mkdirSync(join(tmp, "runs", "q"), { recursive: true });
    writeFileSync(join(tmp, "runs", "q", "2026-12-12.json"), JSON.stringify({ routine: "q", key: "2026-12-12", manual: false, started: "2026-12-12T09:00:00+08:00", status: "done", steps: {} }));
    const res = await handleRoutines(
      new Request("http://x/api/routines/q/run", { method: "POST", headers: { authorization: "Bearer tok" } }),
      new URL("http://x/api/routines/q/run"),
      "tok",
    );
    const body = (await res?.json()) as { ok: boolean; error?: string };
    expect(res?.status).toBe(500);
    expect(body.error).toContain("the run never started");
  });

  test("with no tick advancing the run there is nothing to ask, and no stop file is left for a later run", async () => {
    rmSync(stopFile, { force: true });
    rmSync(lockFile, { force: true });
    const { status, body } = await stop();
    expect(status).toBe(500);
    expect(body.error).toContain("em could not run");
    expect(body.error).toContain("stop waits for em's binary to be back");
    expect(existsSync(stopFile)).toBe(false);
  });
});

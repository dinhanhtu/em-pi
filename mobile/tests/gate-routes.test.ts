import { afterAll, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleGates } from "../gate-routes.ts";

const tmp = mkdtempSync(join(tmpdir(), "em-gate-routes-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const TOKEN = "test-tok";
const req = (method: string, path: string, auth: string | null = `Bearer ${TOKEN}`, body?: unknown) =>
  new Request(`http://x${path}`, {
    method,
    headers: {
      ...(auth ? { authorization: auth } : {}),
      "content-type": "application/json",
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

const writeGate = (dir: string, id: string, overrides: Record<string, unknown> = {}) => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, `${id}.json`),
    JSON.stringify({
      v: 1,
      id,
      routine: "test-routine",
      run: "2026-12-06",
      step: "pick",
      title: "Test gate",
      body: "Pick something",
      options: [{ id: "opt-a", label: "Option A" }, { id: "opt-b", label: "Option B" }],
      multi: false,
      min: 1,
      created: new Date().toISOString(),
      expires: null,
      status: "open",
      answer: null,
      ...overrides,
    }),
  );
};

describe("GET /api/gates", () => {
  test("requires auth", async () => {
    const res = await handleGates(req("GET", "/api/gates", null), new URL("http://x/api/gates"), TOKEN);
    expect(res?.status).toBe(401);
  });

  test("returns gates for authorised caller", async () => {
    const dir = mkdtempSync(join(tmp, "g"));
    writeGate(dir, "gate-a");
    // Override gatesDir via env for this test
    const orig = process.env.EM_ROUTINES_STATE;
    process.env.EM_ROUTINES_STATE = join(dir, "..");
    // Rewrite to make gates/ the dir we wrote to
    const gatesPath = join(join(dir, ".."), "gates");
    mkdirSync(gatesPath, { recursive: true });
    writeGate(gatesPath, "gate-b");
    try {
      const res = await handleGates(req("GET", "/api/gates"), new URL("http://x/api/gates"), TOKEN);
      expect(res?.status).toBe(200);
      const body = await res!.json() as { ok: boolean; gates: unknown[] };
      expect(body.ok).toBe(true);
      expect(Array.isArray(body.gates)).toBe(true);
    } finally {
      if (orig === undefined) delete process.env.EM_ROUTINES_STATE;
      else process.env.EM_ROUTINES_STATE = orig;
    }
  });

  test("returns null for unrelated paths", async () => {
    expect(await handleGates(req("GET", "/api/something"), new URL("http://x/api/something"), TOKEN)).toBeNull();
  });
});

describe("POST /api/gates/:id/answer", () => {
  test("requires write token", async () => {
    const res = await handleGates(
      req("POST", "/api/gates/x/answer", "Bearer wrong", { selected: [] }),
      new URL("http://x/api/gates/x/answer"),
      TOKEN,
    );
    expect(res?.status).toBe(401);
  });

  test("returns 400 for bad gate id", async () => {
    const res = await handleGates(
      req("POST", "/api/gates/bad%20id/answer", `Bearer ${TOKEN}`, { selected: [] }),
      new URL("http://x/api/gates/bad%20id/answer"),
      TOKEN,
    );
    expect(res?.status).toBe(400);
  });

  test("returns 400 when selected is not an array", async () => {
    const dir = mkdtempSync(join(tmp, "r"));
    writeGate(dir, "g1");
    const orig = process.env.EM_ROUTINES_STATE;
    process.env.EM_ROUTINES_STATE = dir;
    mkdirSync(join(dir, "gates"), { recursive: true });
    writeGate(join(dir, "gates"), "g1");
    try {
      const res = await handleGates(
        req("POST", "/api/gates/g1/answer", `Bearer ${TOKEN}`, { selected: "nope" }),
        new URL("http://x/api/gates/g1/answer"),
        TOKEN,
      );
      expect(res?.status).toBe(400);
    } finally {
      if (orig === undefined) delete process.env.EM_ROUTINES_STATE;
      else process.env.EM_ROUTINES_STATE = orig;
    }
  });

  test("answers an open gate successfully", async () => {
    const dir = mkdtempSync(join(tmp, "r"));
    mkdirSync(join(dir, "gates"), { recursive: true });
    writeGate(join(dir, "gates"), "my-gate", { multi: false, min: 1 });
    const orig = process.env.EM_ROUTINES_STATE;
    process.env.EM_ROUTINES_STATE = dir;
    try {
      const res = await handleGates(
        req("POST", "/api/gates/my-gate/answer", `Bearer ${TOKEN}`, { selected: ["opt-a"] }),
        new URL("http://x/api/gates/my-gate/answer"),
        TOKEN,
      );
      expect(res?.status).toBe(200);
      const body = await res!.json() as { ok: boolean; gate: { status: string } };
      expect(body.ok).toBe(true);
      expect(body.gate.status).toBe("answered");
    } finally {
      if (orig === undefined) delete process.env.EM_ROUTINES_STATE;
      else process.env.EM_ROUTINES_STATE = orig;
    }
  });

  // Regression: OK on a "stopped" notice ticked the routine, which started a new run that failed and posted the next notice at once.
  test("wakes the routine for a question its run waits on, not for the notice of a run that already stopped", async () => {
    const dir = mkdtempSync(join(tmp, "r"));
    const gates = join(dir, "gates");
    writeGate(gates, "stopped", { routine: "after-failed", step: "failed", options: [{ id: "ok", label: "OK" }] });
    writeGate(gates, "breaker", { routine: "after-breaker", step: "circuit-breaker", options: [{ id: "ok", label: "OK" }] });
    writeGate(gates, "waiting", { routine: "after-question" });
    const log = join(dir, "ticks.log");
    const tick = join(dir, "tick.sh");
    writeFileSync(tick, `#!/bin/sh\necho "$1" >> ${log}\n`);
    chmodSync(tick, 0o755);
    const orig = { state: process.env.EM_ROUTINES_STATE, tick: process.env.EM_ROUTINE_TICK };
    process.env.EM_ROUTINES_STATE = dir;
    process.env.EM_ROUTINE_TICK = tick;
    const answer = (id: string, selected: string) =>
      handleGates(req("POST", `/api/gates/${id}/answer`, `Bearer ${TOKEN}`, { selected: [selected] }), new URL(`http://x/api/gates/${id}/answer`), TOKEN);
    try {
      expect((await answer("stopped", "ok"))?.status).toBe(200);
      expect((await answer("breaker", "ok"))?.status).toBe(200);
      expect((await answer("waiting", "opt-a"))?.status).toBe(200);
      // The tick is a detached real process the route never awaits, so there is no signal but its line; the last answer's line marks that every earlier spawn has had its turn.
      for (let i = 0; i < 100 && !(existsSync(log) && readFileSync(log, "utf8").includes("after-question")); i++) await Bun.sleep(20);
      expect(readFileSync(log, "utf8").trim().split("\n")).toEqual(["after-question"]);
    } finally {
      for (const [k, v] of [["EM_ROUTINES_STATE", orig.state], ["EM_ROUTINE_TICK", orig.tick]] as const) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });
});

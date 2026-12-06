import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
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
});

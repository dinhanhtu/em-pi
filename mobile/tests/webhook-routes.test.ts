import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleWebhook } from "../webhook-routes.ts";

const tmp = mkdtempSync(join(tmpdir(), "em-webhook-"));
const bin = join(tmp, "fake-em");
const spawnFile = join(tmp, "spawn.txt");
const trigCopy = join(tmp, "trigger-copy.json");
const listFile = join(tmp, "list.json");
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

// `routine list --json` answers from list.json; a run records its argv and copies the trigger file before exiting.
writeFileSync(bin, `#!/bin/sh
if [ "$2" = "list" ]; then cat ${listFile} 2>/dev/null; exit 0; fi
echo "$*" >> ${spawnFile}
prev=""
for a in "$@"; do
  if [ "$prev" = "--trigger-file" ]; then cp "$a" ${trigCopy} 2>/dev/null; fi
  prev="$a"
done
`);
chmodSync(bin, 0o755);

const hex = (c: string) => c.repeat(64);
const token = (name: string, tok: string) => {
  mkdirSync(join(tmp, "webhook"), { recursive: true });
  writeFileSync(join(tmp, "webhook", `${name}.json`), JSON.stringify({ token: tok, created: new Date().toISOString(), routine: name }));
};
const call = (method: string, path: string, body?: unknown, headers?: Record<string, string>) =>
  handleWebhook(new Request(`http://x${path}`, { method, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body), headers }), new URL(`http://x${path}`));
const post = (tok: string, body?: unknown, headers?: Record<string, string>) => call("POST", `/api/webhook/${tok}`, body ?? { ref: "refs/heads/main" }, headers);
const logLines = (name: string) => readFileSync(join(tmp, "webhook", `${name}-log.jsonl`), "utf8").trim().split("\n").map((l) => JSON.parse(l) as Record<string, unknown>);
const spawnCount = () => { try { return readFileSync(spawnFile, "utf8").trim().split("\n").filter(Boolean).length; } catch { return 0; } };
const waitSpawns = async (n: number) => {
  for (let i = 0; i < 40; i++) {
    if (spawnCount() >= n) return true;
    await Bun.sleep(50);
  }
  return spawnCount() >= n;
};
const quiet = () => Bun.sleep(250); // grace to catch a spawn that must not arrive

beforeEach(() => {
  rmSync(join(tmp, "webhook"), { recursive: true, force: true });
  rmSync(spawnFile, { force: true });
  rmSync(trigCopy, { force: true });
  writeFileSync(listFile, JSON.stringify({ routines: [] }));
  process.env.EM_ROUTINES_STATE = tmp;
  process.env.EM_ROUTINE_BIN = bin;
});

describe("routing", () => {
  test("paths outside /api/webhook/ are not ours", async () => {
    expect(await call("POST", "/api/gates", {})).toBeNull();
    expect(await call("GET", "/api/routines")).toBeNull();
    expect(await call("POST", "/api/webhook")).toBeNull();
    expect(await call("POST", "/api/webhook/")).toBeNull();
  });

  test("non-POST on a webhook path is 405", async () => {
    const res = await call("GET", `/api/webhook/${hex("a")}`);
    expect(res!.status).toBe(405);
    await quiet();
    expect(existsSync(spawnFile)).toBe(false);
  });
});

describe("token lookup", () => {
  test("wrong or missing token is 404 and spawns nothing", async () => {
    token("hook-a", hex("a"));
    for (const bad of [hex("b"), "abc", hex("0").slice(0, 63)]) {
      const res = await post(bad);
      expect(res!.status).toBe(404);
      expect(await res!.json()).toEqual({ ok: false, error: "not found" });
    }
    await quiet();
    expect(existsSync(spawnFile)).toBe(false);
  });

  test("percent-encoded traversal in the token is 404 and touches nothing outside the webhook dir", async () => {
    token("hook-t", hex("t"));
    const before = readdirSync(tmp).sort();
    for (const evil of ["..%2f..%2fetc", "%2e%2e%2f%2e%2e", "..%5c..%5cwin.ini", hex("t").slice(0, 62) + "%2f%2f"]) {
      const res = await post(evil);
      expect(res!.status).toBe(404);
    }
    expect(await call("POST", "/api/webhook/../../etc/passwd", {})).toBeNull(); // the URL parser eats raw dot-segments
    expect(readdirSync(tmp).sort()).toEqual(before); // no stray files anywhere in the state dir
    await quiet();
    expect(existsSync(spawnFile)).toBe(false);
  });

  test("a regenerated token invalidates the old one on the very next request", async () => {
    token("hook-j", hex("j"));
    expect((await post(hex("j")))!.status).toBe(200);
    expect(await waitSpawns(1)).toBe(true);
    token("hook-j", hex("e"));
    expect((await post(hex("j")))!.status).toBe(404);
    expect((await post(hex("e")))!.status).toBe(200);
    expect(await waitSpawns(2)).toBe(true);
  });

  test("a routine with no webhook config still serves its token", async () => {
    token("hook-b", hex("b")); // list.json: no routines at all
    const res = await post(hex("b"), { ref: "refs/heads/main" }, { "x-event-name": "push", "idempotency-key": "k1" });
    expect(res!.status).toBe(200);
    expect(await res!.json()).toEqual({ ok: true });
    expect(await waitSpawns(1)).toBe(true);
    const argv = readFileSync(spawnFile, "utf8").trim();
    expect(argv).toMatch(/^routine run hook-b --trigger-file \/tmp\/em-webhook-[0-9a-f-]{36}\.json$/);
    const staged = JSON.parse(readFileSync(trigCopy, "utf8")) as Record<string, unknown>;
    expect(staged.payload).toEqual({ ref: "refs/heads/main" });
    expect(staged.event).toBe("push");
    expect(staged.idempotency_key).toBe("k1");
    expect(logLines("hook-b")).toEqual([{ at: expect.any(Number), idempotency_key: "k1", event: "push", status: "triggered" }]);
    const path = argv.match(/--trigger-file (\S+)/)![1]!;
    for (let i = 0; i < 40 && existsSync(path); i++) await Bun.sleep(50);
    expect(existsSync(path)).toBe(false); // deleted when the child exits
  });
});

describe("concurrency", () => {
  test("two simultaneous POSTs with one Idempotency-Key spawn exactly one run", async () => {
    token("hook-m", hex("m"));
    const [a, b] = await Promise.all([post(hex("m"), { n: 1 }, { "idempotency-key": "cc1" }), post(hex("m"), { n: 1 }, { "idempotency-key": "cc1" })]);
    const answers = [(await a!.json()) as Record<string, unknown>, (await b!.json()) as Record<string, unknown>];
    expect(answers.filter((x) => x.ok === true && x.duplicate === undefined)).toHaveLength(1);
    expect(answers.filter((x) => x.duplicate === true)).toHaveLength(1);
    expect(await waitSpawns(1)).toBe(true);
    await quiet();
    expect(spawnCount()).toBe(1);
    expect(logLines("hook-m").map((l) => l.status).sort()).toEqual(["duplicate", "triggered"]);
  });
});

describe("guards", () => {
  test("an oversized body is 413 before anything runs", async () => {
    token("hook-h", hex("h"));
    const res = await post(hex("h"), { d: "x".repeat(70_000) });
    expect(res!.status).toBe(413);
    const raw = await post(hex("h"), "not json");
    expect(raw!.status).toBe(400);
    await quiet();
    expect(existsSync(spawnFile)).toBe(false);
  });

  test("61 requests in a minute: the 61st is 429", async () => {
    token("hook-g", hex("g"));
    writeFileSync(listFile, JSON.stringify({ routines: [{ name: "hook-g", webhook: { events: ["never"], respect_window: false }, paused: null }] }));
    for (let i = 0; i < 60; i++) {
      const res = await post(hex("g"), {}, { "x-event-name": "push" });
      expect(res!.status).toBe(200);
    }
    const over = await post(hex("g"), {}, { "x-event-name": "push" });
    expect(over!.status).toBe(429);
    await quiet();
    expect(existsSync(spawnFile)).toBe(false);
  });
});

describe("filters", () => {
  test("an event outside webhook.events is skipped, an allowed one triggers", async () => {
    token("hook-e", hex("e"));
    writeFileSync(listFile, JSON.stringify({ routines: [{ name: "hook-e", webhook: { events: ["push"], respect_window: false }, paused: null }] }));
    const off = await post(hex("e"), {}, { "x-event-name": "pr_opened", "idempotency-key": "ee1" });
    expect(await off!.json()).toEqual({ ok: true, skipped: true });
    await quiet();
    expect(existsSync(spawnFile)).toBe(false);
    expect(logLines("hook-e").map((l) => l.status)).toEqual(["skipped"]);
    const on = await post(hex("e"), {}, { "x-event-name": "push", "idempotency-key": "ee2" });
    expect(await on!.json()).toEqual({ ok: true });
    expect(await waitSpawns(1)).toBe(true);
  });

  test("a paused routine answers paused; a past pause deadline does not block", async () => {
    token("hook-f", hex("f"));
    const entry = (paused: unknown) => JSON.stringify({ routines: [{ name: "hook-f", webhook: null, paused }] });
    writeFileSync(listFile, entry({ until: null }));
    expect(await (await post(hex("f")))!.json()).toEqual({ ok: false, paused: true });
    writeFileSync(listFile, entry({ until: new Date(Date.now() + 3_600_000).toISOString() }));
    const held = await post(hex("f"));
    expect(held!.status).toBe(200); // paused answers 200 with ok:false, per spec AC7
    expect(await held!.json()).toMatchObject({ paused: true });
    writeFileSync(listFile, entry({ until: new Date(Date.now() - 60_000).toISOString() }));
    expect(await (await post(hex("f")))!.json()).toEqual({ ok: true });
    expect(await waitSpawns(1)).toBe(true);
    expect(logLines("hook-f").map((l) => l.status)).toEqual(["paused", "paused", "triggered"]);
  });

  test("the same Idempotency-Key within 24h is a duplicate; an older one triggers again", async () => {
    token("hook-c", hex("c"));
    expect(await (await post(hex("c"), { a: 1 }, { "idempotency-key": "k9" }))!.json()).toEqual({ ok: true });
    expect(await waitSpawns(1)).toBe(true);
    const again = await post(hex("c"), { a: 1 }, { "idempotency-key": "k9" });
    expect(await again!.json()).toEqual({ ok: true, duplicate: true });
    await quiet();
    expect(spawnCount()).toBe(1);
    expect(logLines("hook-c").map((l) => l.status)).toEqual(["triggered", "duplicate"]);

    token("hook-d", hex("d"));
    mkdirSync(join(tmp, "webhook"), { recursive: true });
    writeFileSync(join(tmp, "webhook", "hook-d-log.jsonl"), JSON.stringify({ at: Date.now() - 25 * 3_600_000, idempotency_key: "old", event: "", status: "triggered" }) + "\n");
    expect(await (await post(hex("d"), {}, { "idempotency-key": "old" }))!.json()).toEqual({ ok: true });
    expect(await waitSpawns(2)).toBe(true);
  });
});

import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleTime } from "../time-routes.ts";
import { spanOf, spotAtTime } from "../transcript-time.ts";
import { readForward } from "../transcript-forward.ts";

const root = mkdtempSync(join(tmpdir(), "em-pi-time-"));
const file = join(root, "s.jsonl");
const T0 = Date.parse("2026-12-01T00:00:00Z");
const minute = (i: number) => new Date(T0 + i * 60_000).toISOString();
const msg = (i: number, ts: string | undefined) =>
  JSON.stringify({ type: "message", id: `m${i}`, ...(ts ? { timestamp: ts } : {}), message: { role: i % 2 ? "assistant" : "user", content: [{ type: "text", text: `message ${i} ` + "x".repeat(6000) }] } });

const COUNT = 500; // about 3 MB: many halvings, and the final stretch is a few lines
beforeAll(() => {
  const lines = [JSON.stringify({ type: "session", id: "x" })];
  for (let i = 0; i < COUNT; i++) {
    // m250 has no time; lines of other kinds sit between the messages.
    lines.push(msg(i, i === 250 ? undefined : minute(i)));
    if (i % 7 === 0) lines.push(JSON.stringify({ type: "usage", tokens: i }));
  }
  writeFileSync(file, lines.join("\n") + "\n");
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

const idOf = async (time: number) => (await spotAtTime(file, time))?.id;

test("a time gives the first message at or after it", async () => {
  expect(await idOf(T0 + 100 * 60_000)).toBe("m100:0");
  expect(await idOf(T0 + 100 * 60_000 + 1)).toBe("m101:0");
  expect(await idOf(T0 + 100 * 60_000 - 1)).toBe("m100:0");
});

test("every time agrees with reading the whole file", async () => {
  const times = [0, 1, 17, 63, 64, 249, 250, 251, 252, 333, 480, 498, 499].map((i) => T0 + i * 60_000 - 30_000);
  for (const t of times) {
    const want = Array.from({ length: COUNT }, (_, i) => i).filter((i) => i !== 250).find((i) => T0 + i * 60_000 >= t);
    expect(await idOf(t)).toBe(`m${want}:0`);
  }
});

test("before the start is the first message, past the end the last", async () => {
  expect(await idOf(0)).toBe("m0:0");
  expect(await idOf(T0 - 86_400_000)).toBe("m0:0");
  expect(await idOf(T0 + 10 * 86_400_000)).toBe("m499:0");
});

test("a time past the last of a few long messages is still the last message", async () => {
  const few = join(root, "few.jsonl");
  const long = (i: number) => JSON.stringify({ type: "message", id: `L${i}`, timestamp: minute(i), message: { role: "user", content: [{ type: "text", text: "y".repeat(40_000) }] } });
  writeFileSync(few, [long(0), long(1), long(2)].join("\n") + "\n");
  expect((await spotAtTime(few, T0 + 99 * 60_000))?.id).toBe("L2:0");
  expect((await spotAtTime(few, T0 + 60_000))?.id).toBe("L1:0");
});

test("the cursor it gives opens the session at that message", async () => {
  const spot = (await spotAtTime(file, T0 + 333 * 60_000))!;
  const page = await readForward(file, spot.at, 2);
  expect(page.entries.map((e) => e.id)).toEqual(["m333:0", "m334:0"]);
});

test("the span runs from the first to the last message with a time", async () => {
  expect(await spanOf(file)).toEqual({ first: minute(0), last: minute(499) });
});

test("a file with no timestamps has no spot", async () => {
  const bare = join(root, "bare.jsonl");
  writeFileSync(bare, [msg(0, undefined), msg(1, undefined)].join("\n") + "\n");
  expect(await spotAtTime(bare, T0)).toBeNull();
  expect(await spanOf(bare)).toBeNull();
});

test("the route refuses a bad time and an unknown token before looking for the session", async () => {
  const call = (qs: string, auth = "Bearer t") => {
    const u = new URL(`http://x/api/sessions/abc?${qs}`);
    return handleTime(new Request(u.href, { headers: { authorization: auth } }), u, "t");
  };
  expect((await call("time=abc"))!.status).toBe(400);
  expect((await call("time=5", "Bearer no"))!.status).toBe(401);
  expect((await call("time=5"))!.status).toBe(404);
  expect(await call("q=word")).toBeNull();
});

test("the date field round-trips a local time and refuses anything that is not one", async () => {
  const { fromLocalInput, toLocalInput } = await import("../web/src/time.ts");
  const t = new Date(2026, 11, 3, 9, 5).getTime(); // 3 Dec 2026, 09:05 on the phone's clock
  expect(toLocalInput(t)).toBe("2026-12-03T09:05");
  expect(fromLocalInput("2026-12-03T09:05")).toBe(t);
  expect(fromLocalInput("")).toBeNull();
  expect(fromLocalInput("2026-13-45T99:99")).toBeNull();
});

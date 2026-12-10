import { afterEach, expect, test } from "bun:test";
import { quietMiss } from "../web/src/logic.ts";
import { send } from "../web/src/send.ts";

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

test("a request that gets no answer fails with words a person can act on, and a poll keeps the first one off the screen", async () => {
  globalThis.fetch = (() => Promise.reject(new TypeError("Failed to fetch"))) as unknown as typeof fetch;
  const err = await send("/api/panes", { method: "POST" }).catch((e: Error) => e);
  expect((err as Error).message).toBe("The dashboard can't be reached. Check the connection and try again.");
  expect(quietMiss(err, 1, true)).toBe(true);
  expect(quietMiss(err, 2, true)).toBe(false);
});

test("an answer, whatever its status, is passed through untouched", async () => {
  globalThis.fetch = (() => Promise.resolve(new Response("{}", { status: 500 }))) as unknown as typeof fetch;
  expect((await send("/api/panes")).status).toBe(500);
});

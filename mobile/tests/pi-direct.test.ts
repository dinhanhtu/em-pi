// The Pi panel's fast path: the phone frames the Pi's own address when it reaches it and falls back to the proxy
// otherwise. The probe is a no-cors fetch, so "reaches" means any reply at all and "does not" means a rejected fetch.

import { afterEach, beforeEach, expect, test } from "bun:test";
import { directSrc, pickDirect } from "../web/src/piDirect.ts";

const ORIGIN = "https://pi.tail.ts.net";
const real = globalThis.fetch;
let reachable = true;
let probes = 0;

beforeEach(() => {
  reachable = true;
  probes = 0;
  globalThis.fetch = (async (input: string | Request | URL) => {
    const url = String(input);
    if (url === "/pi/_direct") return Response.json({ url: `${ORIGIN}/` });
    probes++;
    if (!reachable) throw new TypeError("network error");
    return new Response(null);
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = real;
});

test("a panel page keeps its path and query on the Pi's own origin", () => {
  expect(directSrc(ORIGIN, "/pi/")).toBe(`${ORIGIN}/`);
  expect(directSrc(ORIGIN, "/pi")).toBe(`${ORIGIN}/`);
  expect(directSrc(ORIGIN, "/pi/browse?path=Rock")).toBe(`${ORIGIN}/browse?path=Rock`);
  expect(directSrc(ORIGIN, "/pinball")).toBe(`${ORIGIN}/pinball`); // only the panel's own prefix is dropped
});

test("the Pi's own address is picked while it answers, else the proxy is the way", async () => {
  expect(await pickDirect(true)).toBe(ORIGIN);
  reachable = false;
  expect(await pickDirect(true)).toBeNull();
  reachable = true;
  expect(await pickDirect(true)).toBe(ORIGIN);
});

test("a verdict is reused until the heartbeat asks fresh", async () => {
  expect(await pickDirect(true)).toBe(ORIGIN);
  const asked = probes;
  reachable = false;
  expect(await pickDirect()).toBe(ORIGIN); // remembered: no new probe
  expect(probes).toBe(asked);
  expect(await pickDirect(true)).toBeNull(); // the heartbeat sees the death
  expect(await pickDirect()).toBeNull(); // and that is what is remembered now
});

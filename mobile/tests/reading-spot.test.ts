import { describe, expect, test } from "bun:test";
import { forgetSpot, rememberSpot, spotOf, SPOT_KEY, storedSpots } from "../web/src/scrollMemory.ts";
import type * as scrollMemory from "../web/src/scrollMemory.ts";

/** A browser storage this test can watch, optionally pre-filled. */
function stubStorage(initial: Record<string, string> = {}): Map<string, string> {
  const bag = new Map<string, string>(Object.entries(initial));
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => bag.get(k) ?? null,
    setItem: (k: string, v: string) => void bag.set(k, v),
    removeItem: (k: string) => void bag.delete(k),
    clear: () => bag.clear(),
    key: () => null,
    length: 0,
  } as Storage;
  return bag;
}

// A fresh visit of the app is a fresh load of this module, and its kept spots reset with it. Bun keys modules
// by the full specifier, so loading the file again under a query gives a second instance of it.
async function freshVisit(visit: string): Promise<typeof scrollMemory> {
  return import(`../web/src/scrollMemory.ts?${visit}`);
}

describe("reading spot memory", () => {
  test("a transcript hands back the message it was left at", () => {
    rememberSpot("s-1", { id: "42", offset: 120 });
    expect(spotOf("s-1")).toEqual({ id: "42", offset: 120 });
  });

  test("a transcript nobody stopped short in asks for nothing", () => {
    expect(spotOf("s-2")).toBeNull();
  });

  test("a spot is held per session, not shared between them", () => {
    rememberSpot("s-3", { id: "7", offset: 10 });
    rememberSpot("s-4", { id: "9", offset: 40 });
    expect(spotOf("s-4")).toEqual({ id: "9", offset: 40 });
    expect(spotOf("s-3")).toEqual({ id: "7", offset: 10 });
  });

  test("a message running off the top of the screen keeps its negative offset", () => {
    rememberSpot("s-5", { id: "3", offset: -40 });
    expect(spotOf("s-5")).toEqual({ id: "3", offset: -40 });
  });

  test("a fractional offset is read as whole pixels, so two reads of one spot agree", () => {
    rememberSpot("s-6", { id: "5", offset: 88.6 });
    expect(spotOf("s-6")).toEqual({ id: "5", offset: 89 });
  });

  test("reaching the newest message forgets the spot", () => {
    rememberSpot("s-7", { id: "11", offset: 300 });
    forgetSpot("s-7");
    expect(spotOf("s-7")).toBeNull();
  });
});

describe("spots kept between visits", () => {
  test("a fresh store hands back the spots it kept", () => {
    const raw = JSON.stringify({ at: 1000, spots: { "s-1": { id: "42", offset: 120 }, "s-2": { id: "7", offset: -40 } } });
    expect(storedSpots(raw, 1000 + 60_000)).toEqual([["s-1", { id: "42", offset: 120 }], ["s-2", { id: "7", offset: -40 }]]);
  });

  test("a store older than the wait is no spot at all", () => {
    const raw = JSON.stringify({ at: 0, spots: { "s-1": { id: "42", offset: 120 } } });
    expect(storedSpots(raw, 30 * 60 * 1000 + 1)).toEqual([]);
  });

  test("a corrupt, unstamped or half store is no spot at all", () => {
    expect(storedSpots(null, 5)).toEqual([]);
    expect(storedSpots("not json", 5)).toEqual([]);
    expect(storedSpots(JSON.stringify({ spots: { "s-1": { id: "42", offset: 1 } } }), 5)).toEqual([]);
    expect(storedSpots(JSON.stringify({ at: 0 }), 5)).toEqual([]);
    expect(storedSpots(JSON.stringify({ at: "yesterday", spots: { "s-1": { id: "42", offset: 1 } } }), 5)).toEqual([]);
  });

  test("a spot without a message, or with an unusable offset, is dropped", () => {
    const raw = JSON.stringify({
      at: 0,
      spots: {
        a: { id: "", offset: 5 },
        b: { id: "1", offset: "x" },
        c: { id: "2", offset: Number.NaN },
        d: null,
        e: { id: "3" },
        f: { id: "4", offset: -40 },
      },
    });
    expect(storedSpots(raw, 0)).toEqual([["f", { id: "4", offset: -40 }]]);
  });

  test("a fresh visit reopens where the last one left reading, a stale one at the newest", async () => {
    stubStorage({ [SPOT_KEY]: JSON.stringify({ at: Date.now(), spots: { "s-1": { id: "42", offset: 120 } } }) });
    const fresh = await freshVisit("v=fresh-spot");
    expect(fresh.spotOf("s-1")).toEqual({ id: "42", offset: 120 });
    stubStorage({ [SPOT_KEY]: JSON.stringify({ at: Date.now() - 60 * 60 * 1000, spots: { "s-1": { id: "42", offset: 120 } } }) });
    const stale = await freshVisit("v=stale-spot");
    expect(stale.spotOf("s-1")).toBeNull();
  });

  test("stopping mid-read writes the spot to the store, and a flick writes it once", async () => {
    const bag = stubStorage();
    const mod = await freshVisit("v=spot-writes");
    mod.rememberSpot("s-1", { id: "10", offset: 500 });
    expect(JSON.parse(bag.get(SPOT_KEY)!).spots["s-1"]).toEqual({ id: "10", offset: 500 });
    // The flick keeps moving: the live spot follows at once, the store waits for the throttle to run out.
    mod.rememberSpot("s-1", { id: "12", offset: 900 });
    expect(mod.spotOf("s-1")).toEqual({ id: "12", offset: 900 });
    expect(JSON.parse(bag.get(SPOT_KEY)!).spots["s-1"]).toEqual({ id: "10", offset: 500 });
  });

  test("forgetting a spot reaches the store at once, so a killed app does not resurrect it", async () => {
    const bag = stubStorage();
    const mod = await freshVisit("v=spot-forget");
    mod.rememberSpot("s-1", { id: "1", offset: 10 });
    mod.rememberSpot("s-1", { id: "2", offset: 20 }); // throttled: the store still holds the first
    mod.forgetSpot("s-1");
    expect(JSON.parse(bag.get(SPOT_KEY)!).spots["s-1"]).toBeUndefined();
    const back = await freshVisit("v=spot-forget-visit");
    expect(back.spotOf("s-1")).toBeNull();
  });
});

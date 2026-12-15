import { describe, expect, test } from "bun:test";
import { forgetPlace, landing, placeOf, rememberPlace, STORE_KEY, storedPlaces } from "../web/src/scrollMemory.ts";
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

// A fresh visit of the app is a fresh load of this module, and its kept places reset with it. Bun keys modules
// by the full specifier, so loading the file again under a query gives a second instance of it; a static import
// cannot do that. The specifier stays a template so tsc does not try to resolve the query part.
async function freshVisit(visit: string): Promise<typeof scrollMemory> {
  return import(`../web/src/scrollMemory.ts?${visit}`);
}

describe("scroll place memory", () => {
  test("a list hands back the place it was left at", () => {
    rememberPlace("panes", 820);
    expect(placeOf("panes")).toBe(820);
  });

  test("a list nobody scrolled asks for nothing", () => {
    expect(placeOf("sessions")).toBe(0);
  });

  test("a place is held per list, not shared between them", () => {
    rememberPlace("inbox", 300);
    rememberPlace("projects", 90);
    expect(placeOf("projects")).toBe(90);
    expect(placeOf("inbox")).toBe(300);
  });

  test("a bounce above the top, or no signal at all, is the top of the list", () => {
    rememberPlace("alerts", -40);
    expect(placeOf("alerts")).toBe(0);
    rememberPlace("alerts", Number.NaN);
    expect(placeOf("alerts")).toBe(0);
    rememberPlace("alerts", 400);
    rememberPlace("alerts", Number.POSITIVE_INFINITY);
    expect(placeOf("alerts")).toBe(0);
  });

  test("a place below the whole number is that number, so two reads of one place agree", () => {
    rememberPlace("tasks", 240.6);
    expect(placeOf("tasks")).toBe(240);
  });
});

describe("landing in a list that changed while you were away", () => {
  test("a list the same length lands where it was left", () => {
    expect(landing(800, 4000, 500)).toBe(800);
  });

  test("a list that got shorter lands at its bottom, never past it", () => {
    // A pane closed while it was being read, so the list is 300 tall instead of 4000.
    expect(landing(800, 800, 500)).toBe(300);
    expect(landing(800, 500, 500)).toBe(0);
  });

  test("a list still loading its rows is only as tall as the screen, so nothing is asked for yet", () => {
    expect(landing(800, 500, 500)).toBe(0);
  });

  test("a place above the top is the top", () => {
    expect(landing(-10, 4000, 500)).toBe(0);
  });

  test("a fractional place never asks for a pixel that is not there", () => {
    expect(landing(800.9, 1300, 500)).toBe(800);
  });
});

describe("places kept between visits", () => {
  test("a fresh store hands back the places it kept", () => {
    const raw = JSON.stringify({ at: 1000, places: { panes: 820, inbox: 300 } });
    expect(storedPlaces(raw, 1000 + 60_000)).toEqual([["panes", 820], ["inbox", 300]]);
  });

  test("a store older than the wait is no place at all", () => {
    const raw = JSON.stringify({ at: 0, places: { panes: 820 } });
    expect(storedPlaces(raw, 30 * 60 * 1000 + 1)).toEqual([]);
  });

  test("a corrupt, unstamped or half store is no place at all", () => {
    expect(storedPlaces(null, 5)).toEqual([]);
    expect(storedPlaces("not json", 5)).toEqual([]);
    expect(storedPlaces(JSON.stringify({ places: { panes: 820 } }), 5)).toEqual([]);
    expect(storedPlaces(JSON.stringify({ at: 0 }), 5)).toEqual([]);
    expect(storedPlaces(JSON.stringify({ at: "yesterday", places: { panes: 820 } }), 5)).toEqual([]);
  });

  test("a stored place is read as whole pixels, and an unusable one is dropped", () => {
    const raw = JSON.stringify({ at: 0, places: { panes: 240.6, alerts: -30, ghost: "x", tasks: null } });
    expect(storedPlaces(raw, 0)).toEqual([["panes", 240]]);
  });

  test("a place of zero is kept, so a list scrolled back to the top opens at the top", () => {
    expect(storedPlaces(JSON.stringify({ at: 0, places: { tasks: 0 } }), 0)).toEqual([["tasks", 0]]);
  });

  test("a fresh visit opens where the last one left it, a stale one at the top", async () => {
    stubStorage({ [STORE_KEY]: JSON.stringify({ at: Date.now(), places: { panes: 640 } }) });
    const fresh = await freshVisit("v=fresh-visit");
    expect(fresh.placeOf("panes")).toBe(640);
    stubStorage({ [STORE_KEY]: JSON.stringify({ at: Date.now() - 60 * 60 * 1000, places: { panes: 640 } }) });
    const stale = await freshVisit("v=stale-visit");
    expect(stale.placeOf("panes")).toBe(0);
  });

  test("scrolling writes the place to the store, and a flick writes it once", async () => {
    const bag = stubStorage();
    const mod = await freshVisit("v=writes");
    mod.rememberPlace("stats", 500);
    expect(JSON.parse(bag.get(STORE_KEY)!).places.stats).toBe(500);
    // The flick keeps moving: the live place follows at once, the store waits for the throttle to run out.
    mod.rememberPlace("stats", 900);
    expect(mod.placeOf("stats")).toBe(900);
    expect(JSON.parse(bag.get(STORE_KEY)!).places.stats).toBe(500);
  });

  test("forgetting a place drops it from memory and storage without touching other places", async () => {
    const bag = stubStorage({ [STORE_KEY]: JSON.stringify({ at: Date.now(), places: { "doc:a": 800, "doc:b": 400 } }) });
    const mod = await freshVisit("v=forget");
    expect(mod.placeOf("doc:a")).toBe(800);
    mod.forgetPlace("doc:a");
    expect(mod.placeOf("doc:a")).toBe(0);
    expect(mod.placeOf("doc:b")).toBe(400);
    expect(JSON.parse(bag.get(STORE_KEY)!).places).toEqual({ "doc:b": 400 });
    // Forgetting an unknown key is a no-op.
    forgetPlace("missing");
  });
});

import { describe, expect, test } from "bun:test";
import { panelPageOf } from "../web/src/logic.ts";
import { PANEL_PAGE_FRESH_MS, storedPanelPlaces } from "../web/src/panelPages.ts";

describe("panelPageOf", () => {
  test("a page of the panel is worth coming back to, with its query", () => {
    expect(panelPageOf("https://dash.example/pi/wifi")).toBe("/pi/wifi");
    expect(panelPageOf("https://dash.example/pi/library/recent")).toBe("/pi/library/recent");
    expect(panelPageOf("https://dash.example/pi/browse?path=Rock%2FOld")).toBe("/pi/browse?path=Rock%2FOld");
  });
  test("the panel's top, its internal reads and its files keep nothing", () => {
    expect(panelPageOf("https://dash.example/pi/")).toBeNull(); // the top is where an empty visit starts anyway
    expect(panelPageOf("https://dash.example/pi")).toBeNull();
    expect(panelPageOf("https://dash.example/pi/frag/now")).toBeNull(); // a live region's read, not a page
    expect(panelPageOf("https://dash.example/pi/act/player/volume")).toBeNull(); // reopening it would run the command
    expect(panelPageOf("https://dash.example/pi/style.css")).toBeNull();
    expect(panelPageOf("https://dash.example/pi/manifest.webmanifest")).toBeNull();
    expect(panelPageOf("https://dash.example/pi/icon-192.png")).toBeNull();
  });
  test("an address outside the panel, or none at all, keeps nothing", () => {
    expect(panelPageOf("https://dash.example/panes")).toBeNull();
    expect(panelPageOf("https://dash.example/pizza")).toBeNull(); // the prefix is a path, not a word
    expect(panelPageOf("about:blank")).toBeNull(); // the blank document before the panel's page arrives
    expect(panelPageOf("")).toBeNull();
    expect(panelPageOf("not an address")).toBeNull();
  });
  test("a panel mounted under another prefix reads its own pages", () => {
    expect(panelPageOf("https://dash.example/pcnode/health", "/pcnode")).toBe("/pcnode/health");
    expect(panelPageOf("https://dash.example/pi/wifi", "/pcnode")).toBeNull();
  });
  test("the host's one-shot ok/err flash never rides along as a kept place", () => {
    expect(panelPageOf("https://dash.example/pi/bluetooth?err=unknown%20bluetooth%20action")).toBe("/pi/bluetooth");
    expect(panelPageOf("https://dash.example/pi/player?ok=1")).toBe("/pi/player");
    // a real query next to the flash survives; only ok/err are stripped
    expect(panelPageOf("https://dash.example/pi/browse?path=Rock&err=boom")).toBe("/pi/browse?path=Rock");
  });
});

describe("storedPanelPlaces", () => {
  const now = 1_700_000_000_000;
  const line = (at: number, pages: unknown) => JSON.stringify({ at, pages });
  const spot = (page: string, y: unknown) => ({ page, y });

  test("the place a visit left is read back", () => {
    expect(storedPanelPlaces(line(now, { pi: spot("/pi/wifi", 800) }), now)).toEqual([["pi", { page: "/pi/wifi", y: 800 }]]);
    expect(storedPanelPlaces(line(now - 6 * 24 * 60 * 60 * 1000, { pi: spot("/pi/system", 0) }), now)).toEqual([["pi", { page: "/pi/system", y: 0 }]]);
  });
  test("a line written before the scroll was kept reads as that page's top", () => {
    expect(storedPanelPlaces(line(now, { pi: "/pi/wifi" }), now)).toEqual([["pi", { page: "/pi/wifi", y: 0 }]]);
  });
  test("a missing, corrupt or stale line keeps nothing", () => {
    expect(storedPanelPlaces(null, now)).toEqual([]);
    expect(storedPanelPlaces("", now)).toEqual([]);
    expect(storedPanelPlaces("{", now)).toEqual([]);
    expect(storedPanelPlaces("[]", now)).toEqual([]);
    expect(storedPanelPlaces(JSON.stringify({ pages: { pi: "/pi/wifi" } }), now)).toEqual([]); // no stamp to age
    expect(storedPanelPlaces(line(now - PANEL_PAGE_FRESH_MS - 1, { pi: "/pi/wifi" }), now)).toEqual([]);
  });
  test("a value that is not a place of this app is dropped, the rest survives", () => {
    expect(storedPanelPlaces(line(now, {
      gone: "https://elsewhere.example/pi/wifi", // a full address could point at another site
      other: "//elsewhere.example/pi/wifi",
      count: 5,
      blank: "",
      noPage: spot("", 40),
      full: spot("https://elsewhere.example/pi/wifi", 40),
      kept: spot("/pi/library", 40),
    }), now)).toEqual([["kept", { page: "/pi/library", y: 40 }]]);
  });
  test("a scroll that cannot be trusted comes back at the top, the page survives", () => {
    expect(storedPanelPlaces(line(now, {
      a: spot("/pi/wifi", "far"), // a word is not a place
      b: spot("/pi/wifi", NaN),
      c: spot("/pi/wifi", -50), // above the top is the top
      d: spot("/pi/wifi", 99_999_999), // past any page the panel serves
      e: spot("/pi/wifi", 120.7), // a zoomed page rests between pixels
    }), now)).toEqual([
      ["a", { page: "/pi/wifi", y: 0 }],
      ["b", { page: "/pi/wifi", y: 0 }],
      ["c", { page: "/pi/wifi", y: 0 }],
      ["d", { page: "/pi/wifi", y: 1_000_000 }],
      ["e", { page: "/pi/wifi", y: 121 }],
    ]);
  });
});

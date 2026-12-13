import { describe, expect, test } from "bun:test";
import { panelPageOf } from "../web/src/logic.ts";
import { PANEL_PAGE_FRESH_MS, storedPanelPages } from "../web/src/panelPages.ts";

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
});

describe("storedPanelPages", () => {
  const now = 1_700_000_000_000;
  const line = (at: number, pages: unknown) => JSON.stringify({ at, pages });

  test("the pages a visit left are read back", () => {
    expect(storedPanelPages(line(now, { pi: "/pi/wifi" }), now)).toEqual([["pi", "/pi/wifi"]]);
    expect(storedPanelPages(line(now - 6 * 24 * 60 * 60 * 1000, { pi: "/pi/system" }), now)).toEqual([["pi", "/pi/system"]]);
  });
  test("a missing, corrupt or stale line keeps nothing", () => {
    expect(storedPanelPages(null, now)).toEqual([]);
    expect(storedPanelPages("", now)).toEqual([]);
    expect(storedPanelPages("{", now)).toEqual([]);
    expect(storedPanelPages("[]", now)).toEqual([]);
    expect(storedPanelPages(JSON.stringify({ pages: { pi: "/pi/wifi" } }), now)).toEqual([]); // no stamp to age
    expect(storedPanelPages(line(now - PANEL_PAGE_FRESH_MS - 1, { pi: "/pi/wifi" }), now)).toEqual([]);
  });
  test("a value that is not a page of this app is dropped, the rest survives", () => {
    expect(storedPanelPages(line(now, {
      gone: "https://elsewhere.example/pi/wifi", // a full address could point at another site
      other: "//elsewhere.example/pi/wifi",
      count: 5,
      blank: "",
      kept: "/pi/library",
    }), now)).toEqual([["kept", "/pi/library"]]);
  });
});

import { describe, expect, test } from "bun:test";
import { backTabHash, landingTab, NAV_TABS, rememberTab, storedTab, TAB_FRESH_MS, TAB_KEY } from "../web/src/tabMemory.ts";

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

describe("tab landing memory", () => {
  test("a fresh opening lands on the tab the app was left at", () => {
    stubStorage();
    rememberTab("stats");
    expect(landingTab()).toBe("stats");
  });

  test("an app nobody ever moved off Panes asks for nothing", () => {
    stubStorage();
    expect(landingTab()).toBeNull();
  });

  test("panes is kept too, so a tab visit clears an older Tasks", () => {
    stubStorage();
    rememberTab("tasks");
    rememberTab("panes");
    expect(landingTab()).toBe("panes");
  });

  test("the next tab replaces the left one", () => {
    stubStorage();
    rememberTab("sessions");
    rememberTab("tasks");
    expect(landingTab()).toBe("tasks");
  });

  test("a detour keeps the tab you came from", () => {
    stubStorage();
    rememberTab("stats");
    for (const view of ["pane", "session", "inbox", "pi", "pc", "alerts", "pins", "projects", "devices", "terminal", "git", "share"] as const) rememberTab(view);
    expect(landingTab()).toBe("stats");
  });

  test("every kept value is a tab the app can open", () => {
    stubStorage();
    for (const tab of NAV_TABS) {
      rememberTab(tab);
      expect(landingTab()).toBe(tab);
    }
  });

  test("a tab left over a week ago lands at Panes again", () => {
    const now = 1_700_000_000_000;
    expect(storedTab(JSON.stringify({ at: now - TAB_FRESH_MS + 60_000, tab: "tasks" }), now)).toBe("tasks");
    expect(storedTab(JSON.stringify({ at: now - TAB_FRESH_MS - 1000, tab: "tasks" }), now)).toBeNull();
  });

  test("a missing, corrupt or foreign line is dropped, not obeyed", () => {
    const now = 1_700_000_000_000;
    expect(storedTab(null, now)).toBeNull();
    expect(storedTab("not json", now)).toBeNull();
    expect(storedTab(JSON.stringify({ tab: "tasks" }), now)).toBeNull(); // no stamp
    expect(storedTab(JSON.stringify({ at: "yesterday", tab: "tasks" }), now)).toBeNull();
    for (const junk of ["session", "panes/", "Tasks", "", "42", "null"]) {
      expect(storedTab(JSON.stringify({ at: now, tab: junk }), now)).toBeNull();
    }
    expect(storedTab(JSON.stringify({ at: now, tab: 42 }), now)).toBeNull();
    expect(storedTab(JSON.stringify(["tasks"]), now)).toBeNull();
  });

  test("a detour's Back returns to the tab you came from", () => {
    stubStorage();
    rememberTab("tasks");
    expect(backTabHash()).toBe("#/tasks");
    rememberTab("stats");
    expect(backTabHash()).toBe("#/stats");
    rememberTab("pi"); // a detour keeps the tab, and Back with it
    expect(backTabHash()).toBe("#/stats");
  });

  test("with nothing kept, Back still means Panes", () => {
    stubStorage();
    expect(backTabHash()).toBe("#/panes");
    const now = Date.now();
    stubStorage({ [TAB_KEY]: JSON.stringify({ at: now - TAB_FRESH_MS - 1000, tab: "tasks" }) });
    expect(backTabHash()).toBe("#/panes"); // a week-old line opens Panes, as it does on a fresh opening
    stubStorage({ [TAB_KEY]: "not json" });
    expect(backTabHash()).toBe("#/panes");
  });

  test("the line lands under its own key, alone", () => {
    const bag = stubStorage({ "em-pi.scroll-places": JSON.stringify({ at: Date.now(), places: { tasks: 800 } }) });
    rememberTab("tasks");
    expect(bag.size).toBe(2);
    expect(JSON.parse(bag.get(TAB_KEY) ?? "{}").tab).toBe("tasks");
  });
});

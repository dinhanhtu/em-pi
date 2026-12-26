import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { newestKey, newestLines, type NewestState } from "../tui/explorer-newest.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = { paneId: "rx:a1b2c3", agent: "omp", name: "api work", cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane;
const f = (path: string) => ({ path, name: path.split("/").pop()!, size: 5 * 1048576, mtime: Date.now() });
const state = (over: Partial<NewestState> = {}): NewestState => ({ files: [f("a/app.apk"), f("b/main.ts")], truncated: false, q: "", word: null, sel: 0, ...over });

describe("the newest list's keys and rows", () => {
  test("it moves, opens the chosen file, reads again and leaves", () => {
    const s = state();
    expect(newestKey(s, "j")).toBeNull();
    expect(s.sel).toBe(1);
    expect(newestKey(s, "down")).toBeNull();
    expect(s.sel).toBe(1);
    expect(newestKey(s, "enter")).toBe("open");
    expect(newestKey(s, "r")).toBe("read");
    expect(newestKey(s, "q")).toBe("close");
    expect(newestKey(state({ files: [] }), "enter")).toBeNull();
  });
  test("typed words apply on Enter, and Esc drops them while keeping the words in force", () => {
    const s = state({ q: "apk" });
    newestKey(s, "/");
    expect(s.word).toBe("apk");
    newestKey(s, "backspace");
    newestKey(s, "x");
    expect(s.word).toBe("apx");
    newestKey(s, "esc");
    expect(s.word).toBeNull();
    expect(s.q).toBe("apk");
    newestKey(s, "/");
    newestKey(s, " ");
    expect(newestKey(s, "enter")).toBe("read");
    expect(s.q).toBe("apk");
  });
  test("a row carries the path and the phone's meta; an empty list and a cut walk say so", () => {
    expect(plain(newestLines(state(), 80)[0]!)).toMatch(/^ {2}a\/app\.apk 5\.0 MB · /);
    expect(plain(newestLines(state({ files: [] }), 80).join("\n"))).toBe("No files in the project.");
    expect(plain(newestLines(state({ files: [], q: "zz" }), 80).join("\n"))).toBe("No file in the project has that in its path.");
    expect(plain(newestLines(state({ truncated: true }), 200).at(-1)!)).toContain("30,000 files");
  });
});

describe("n in the Explorer", () => {
  test("it lists the project's newest files, narrows them by name, opens one and returns to the list", async () => {
    const calls: string[] = [];
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      calls.push(path);
      if (path === "/api/panes") return [pane];
      if (path.includes("/screen")) return { lines: "raw screen line" };
      if (path.includes("/explorer/changed")) return { paths: [] };
      if (path.includes("/explorer/newest")) {
        const q = new URL(path, "http://x").searchParams.get("q");
        return { files: q ? [f("app/build/app.apk")] : [f("src/a.ts"), f("app/build/app.apk")], truncated: false };
      }
      if (path.includes("/explorer/file")) return { ...f("app/build/app.apk"), binary: true, text: "", truncated: false, tail: false };
      if (path.includes("/explorer")) return { root: "/w/em-pi", rootName: "em-pi", path: "", entries: [], truncated: false };
      return { gates: [], runs: [] };
    }) as typeof api.get;
    const app = new App(api, () => ({ w: 80, h: 24 }), () => {});
    const press = async (...keys: string[]) => {
      for (const k of keys) {
        app.key(k);
        const { promise, resolve } = Promise.withResolvers<void>();
        setImmediate(resolve);
        await promise;
      }
    };
    await app.poll();
    await press("enter", "f", "n");
    expect(calls.at(-1)).toBe("/api/panes/rx%3Aa1b2c3/explorer/newest");
    let screen = plain(renderApp(app).join("\n"));
    expect(screen).toContain("Newest");
    expect(screen).toContain("src/a.ts");
    expect(screen).toContain("app/build/app.apk");

    await press("/", "a", "p", "k", "enter");
    expect(calls.at(-1)).toBe("/api/panes/rx%3Aa1b2c3/explorer/newest?q=apk");
    screen = plain(renderApp(app).join("\n"));
    expect(screen).not.toContain("src/a.ts");
    expect(screen).toContain("app/build/app.apk");

    await press("enter");
    expect(calls.at(-1)).toBe("/api/panes/rx%3Aa1b2c3/explorer/file?path=app%2Fbuild%2Fapp.apk");
    expect(plain(renderApp(app).join("\n"))).toContain("Binary file");
    await press("q");
    expect(plain(renderApp(app).join("\n"))).toContain("Newest");
    await press("q");
    expect(app.mode.k).toBe("explorer");
    expect(plain(renderApp(app).join("\n"))).toContain("Explorer");
  });
});

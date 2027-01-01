import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { changedLines, startChanged } from "../tui/explorer-changed.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = { paneId: "rx:a1b2c3", agent: "omp", name: "api work", cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane;

describe("the changed list's rows", () => {
  test("lists files and new folders alphabetically and notes any cut past 60", () => {
    const rows = changedLines(startChanged(["z.ts", "fresh/", "a/b.ts"]), 80).map(plain);
    expect(rows).toEqual(["  a/b.ts changed", "  fresh/ new folder", "  z.ts changed"]);
    expect(plain(changedLines(startChanged([]), 80)[0]!)).toBe("Nothing changed in the project.");
    const many = Array.from({ length: 63 }, (_, i) => `f${String(i).padStart(2, "0")}.ts`);
    const cut = changedLines(startChanged(many), 80).map(plain);
    expect(cut.length).toBe(61);
    expect(cut.at(-1)).toBe("And 3 more.");
  });
});

describe("c in the Explorer folder view", () => {
  test("does nothing when nothing changed, and lists, opens and refreshes changed items on a rex pane", async () => {
    let changedPaths: string[] = [];
    const calls: string[] = [];
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      calls.push(path);
      if (path === "/api/panes") return [pane];
      if (path.includes("/screen")) return { lines: "raw screen line" };
      if (path.includes("/explorer/changed")) return { paths: changedPaths };
      if (path.includes("/explorer/file")) return { path: "a/b.ts", name: "b.ts", size: 12, mtime: Date.now(), binary: false, text: "export const x = 1;", truncated: false };
      if (path.includes("/explorer")) return { root: "/w/em-pi", rootName: "em-pi", path: path.includes("path=fresh") ? "fresh" : "", entries: [], truncated: false };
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
    const screen = () => plain(renderApp(app).join("\n"));

    await app.poll();
    await press("enter", "f");
    expect(screen()).not.toContain("c changed");
    await press("c");
    expect(screen()).not.toContain("Changed (");

    changedPaths = ["z.ts", "fresh/", "a/b.ts"];
    await press("r");
    expect(screen()).toContain("c changed (3)");

    await press("c");
    expect(screen()).toContain("Changed (3)");
    expect(screen()).toContain("a/b.ts changed");
    expect(screen()).toContain("fresh/ new folder");

    changedPaths = ["fresh/", "a/b.ts"];
    await press("r");
    expect(calls.at(-1)).toBe("/api/panes/rx%3Aa1b2c3/explorer/changed");
    expect(screen()).toContain("Changed (2)");
    expect(screen()).not.toContain("z.ts");

    await press("enter");
    expect(calls.at(-1)).toBe("/api/panes/rx%3Aa1b2c3/explorer/file?path=a%2Fb.ts");
    expect(screen()).toContain("export const x = 1;");
    await press("q");
    expect(screen()).toContain("Changed (2)");

    await press("down", "enter");
    expect(calls).toContain("/api/panes/rx%3Aa1b2c3/explorer?path=fresh");
    expect(screen()).toContain("em-pi / fresh");
    expect(screen()).not.toContain("Changed (2)");
  });
});

import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { findLines, startFind, type FindState } from "../tui/explorer-find.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = { paneId: "rx:a1b2c3", agent: "omp", name: "api work", cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane;
const hit = (path: string, kind: "dir" | "file" = "file") => ({ path, name: path.split("/").pop()!, kind });

describe("the find list's rows", () => {
  test("a folder carries a slash and both say what they are; an empty list and a cut search say why", () => {
    const s: FindState = { ...startFind(), word: null, q: "grad", files: [hit("android/app/build.gradle"), hit("android/gradle", "dir")] };
    const rows = findLines(s, 80).map(plain);
    expect(rows[0]).toBe("  android/app/build.gradle file");
    expect(rows[1]).toBe("  android/gradle/ folder");
    expect(plain(findLines({ ...s, files: [] }, 80)[0]!)).toBe("Nothing in the project matches.");
    expect(plain(findLines(startFind(), 80)[0]!)).toContain("Type words");
    expect(plain(findLines({ ...s, truncated: true }, 200).at(-1)!)).toContain("Showing the best 2");
  });
});

describe("s in the Explorer", () => {
  test("it finds files and folders anywhere in the project, opens a folder and a file, and refuses one letter", async () => {
    const calls: string[] = [];
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      calls.push(path);
      if (path === "/api/panes") return [pane];
      if (path.includes("/screen")) return { lines: "raw screen line" };
      if (path.includes("/explorer/changed")) return { paths: [] };
      if (path.includes("/explorer/find")) return { matches: [hit("android/app/build.gradle"), hit("android/gradle", "dir")], truncated: false };
      if (path.includes("/explorer/file")) return { path: "android/app/build.gradle", name: "build.gradle", size: 9, mtime: Date.now(), binary: false, text: "plugins {}", truncated: false };
      if (path.includes("/explorer")) return { root: "/w/em-pi", rootName: "em-pi", path: path.includes("path=") ? "android/gradle" : "", entries: [], truncated: false };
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
    await press("enter", "f", "s");
    expect(screen()).toContain("Find");

    const before = calls.length;
    await press("g", "enter");
    expect(calls.length).toBe(before);
    expect(screen()).toContain("at least 2 letters");

    await press("/", "r", "a", "d", "enter");
    expect(calls.at(-1)).toBe("/api/panes/rx%3Aa1b2c3/explorer/find?q=grad");
    expect(screen()).toContain("android/gradle/ folder");

    await press("enter");
    expect(calls.at(-1)).toBe("/api/panes/rx%3Aa1b2c3/explorer/file?path=android%2Fapp%2Fbuild.gradle");
    expect(screen()).toContain("plugins {}");
    await press("q");
    expect(screen()).toContain("android/app/build.gradle file");

    await press("down", "enter");
    expect(calls.at(-1)).toBe("/api/panes/rx%3Aa1b2c3/explorer/changed");
    expect(screen()).toContain("em-pi / android / gradle");
    expect(screen()).not.toContain("Find ");
  });
});

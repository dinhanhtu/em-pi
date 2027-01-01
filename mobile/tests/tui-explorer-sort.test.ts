import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import type { ExplorerEntry } from "../web/src/explorerLogic.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { explorerRows, nextExplorerOrder } from "../tui/explorer.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = { paneId: "rx:a1b2c3", agent: "omp", name: "api work", cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane;

const entries: ExplorerEntry[] = [
  { name: "bdir", path: "bdir", kind: "dir", size: 0, mtime: 100 },
  { name: "adir", path: "adir", kind: "dir", size: 0, mtime: 300 },
  { name: "alpha.ts", path: "alpha.ts", kind: "file", size: 50, mtime: 200 },
  { name: "beta.ts", path: "beta.ts", kind: "file", size: 500, mtime: 150 },
  { name: "gamma.ts", path: "gamma.ts", kind: "file", size: 100, mtime: 400 },
];

describe("Explorer sort order", () => {
  test("cycles name -> newest -> largest -> name and sorts entries like the phone", () => {
    expect(nextExplorerOrder()).toBe("newest");
    expect(nextExplorerOrder("name")).toBe("newest");
    expect(nextExplorerOrder("newest")).toBe("largest");
    expect(nextExplorerOrder("largest")).toBe("name");

    const names = (order: "name" | "newest" | "largest") =>
      explorerRows({ entries, filter: "", path: "", order }).map((r) => (r.up ? ".." : r.entry.name));

    expect(names("name")).toEqual(["bdir", "adir", "alpha.ts", "beta.ts", "gamma.ts"]);
    expect(names("newest")).toEqual(["adir", "bdir", "gamma.ts", "alpha.ts", "beta.ts"]);
    expect(names("largest")).toEqual(["bdir", "adir", "beta.ts", "gamma.ts", "alpha.ts"]);
  });

  test("o in Explorer cycles sort order on a rex pane and keeps it across subfolders", async () => {
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      if (path === "/api/panes") return [pane];
      if (path.includes("/screen")) return { lines: "raw screen line" };
      if (path.includes("/explorer/changed")) return { paths: [] };
      if (path.includes("/explorer?path=adir")) {
        return { root: "/w/em-pi", rootName: "em-pi", path: "adir", entries: entries.slice(2), truncated: false };
      }
      if (path.includes("/explorer")) {
        return { root: "/w/em-pi", rootName: "em-pi", path: "", entries, truncated: false };
      }
      return { gates: [], runs: [] };
    }) as typeof api.get;
    const app = new App(api, () => ({ w: 100, h: 24 }), () => {});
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
    expect(screen()).toContain("o sort (name)");
    expect(screen()).not.toContain("· by ");

    await press("o");
    const newestScreen = screen();
    expect(newestScreen).toContain("· by newest");
    expect(newestScreen).toContain("o sort (newest)");
    expect(newestScreen.indexOf("adir/")).toBeLessThan(newestScreen.indexOf("bdir/"));
    expect(newestScreen.indexOf("gamma.ts")).toBeLessThan(newestScreen.indexOf("alpha.ts"));

    // Entering a subfolder keeps the chosen sort order and puts the cursor on the first sorted entry after ../.
    await press("enter");
    const subScreen = screen();
    expect(subScreen).toContain("em-pi / adir · by newest");
    expect(subScreen.indexOf("gamma.ts")).toBeLessThan(subScreen.indexOf("beta.ts"));

    await press("o");
    const largestScreen = screen();
    expect(largestScreen).toContain("· by largest");
    expect(largestScreen).toContain("o sort (largest)");
    expect(largestScreen.indexOf("beta.ts")).toBeLessThan(largestScreen.indexOf("gamma.ts"));

    await press("o");
    expect(screen()).toContain("o sort (name)");
    expect(screen()).not.toContain("· by ");
  });
});

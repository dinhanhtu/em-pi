import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import type { ExplorerDir, ExplorerEntry, ExplorerFile } from "../web/src/explorerLogic.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { explorerFileLines, explorerFileMeta, explorerLines, explorerRows } from "../tui/explorer.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = { paneId: "rx:a1b2c3", agent: "omp", name: "api work", cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane;

const entry = (path: string, kind: ExplorerEntry["kind"], size = 0, mtime = Date.now()): ExplorerEntry => ({
  name: path.split("/").pop()!,
  path,
  kind,
  size,
  mtime,
});

const file = (path: string, text: string, extra: Partial<ExplorerFile> = {}): ExplorerFile => ({
  path,
  name: path.split("/").pop()!,
  size: text.length,
  mtime: Date.now(),
  binary: false,
  text,
  truncated: false,
  tail: false,
  ...extra,
});

describe("the phone's Explorer lists and file rendering", () => {
  test("folders and files in order, the changed dot, meta, and `..` leading unless a filter is on", () => {
    const entries = [entry("src", "dir", 0, 0), entry("README.md", "file", 2048, Date.now()), entry("blob.bin", "file", 1024, Date.now())];
    const state = { entries, changed: ["src/a.ts", "README.md"], path: "", filter: "" };
    expect(explorerRows(state).map((r) => (r.up ? ".." : r.entry.path))).toEqual(["src", "README.md", "blob.bin"]);
    const out = explorerLines(state, 60).map(plain);
    expect(out[0]).toContain("src/");
    expect(out[0]).toContain("folder");
    expect(out[1]).toContain("README.md ●");
    expect(out[1]).toContain("2 KB");
    expect(out[2]).not.toContain("●");
    expect(out.every((l) => [...l].length <= 60)).toBe(true);
    expect(explorerRows({ ...state, path: "src", filter: "" })[0]).toEqual({ up: true });
    expect(explorerRows({ ...state, path: "src", filter: "read" }).map((r) => (r.up ? ".." : r.entry.path))).toEqual(["README.md"]);
    expect(explorerLines({ ...state, filter: "zzz" }, 60).map(plain)).toEqual(["Nothing in this folder matches."]);
  });

  test("a file's lines, CRLF and the trailing newline, an empty file, binary and image notices, and the cut", () => {
    expect(explorerFileLines(file("a.txt", "one\r\ntwo\n"), 40).map(plain)).toEqual(["one", "two"]);
    expect(explorerFileLines(file("e.txt", ""), 40).map(plain)).toEqual(["(empty file)"]);
    expect(explorerFileLines(file("b.bin", "", { binary: true, size: 1024 }), 60).map(plain)[0]).toContain("Binary file");
    expect(explorerFileLines(file("p.png", "", { binary: true, size: 2048 }), 60).map(plain)[0]).toContain("Image file");
    expect(explorerFileMeta(file("a.txt", "x", { truncated: true, size: 204800 }))).toContain("first 200 KB");
    expect(explorerFileMeta(file("a.txt", "x", { truncated: true, tail: true, size: 204800 }))).toContain("last 200 KB");
  });
});

describe("f in an open pane", () => {
  function setup() {
    const calls: string[] = [];
    const dirs: Record<string, ExplorerDir> = {
      "": { root: "/w/em-pi", rootName: "em-pi", path: "", entries: [entry("src", "dir", 0, 0), entry("README.md", "file", 2048, Date.now()), entry("blob.bin", "file", 1024, Date.now())], truncated: false },
      src: { root: "/w/em-pi", rootName: "em-pi", path: "src", entries: [entry("src/a.ts", "file", 100, Date.now()), entry("src/sub", "dir", 0, 0)], truncated: false },
    };
    const text = Array.from({ length: 40 }, (_, i) => `line ${i + 1}`).join("\n") + "\n";
    const files: Record<string, ExplorerFile> = {
      "README.md": file("README.md", "# readme\n"),
      "src/a.ts": file("src/a.ts", text),
      "blob.bin": file("blob.bin", "", { binary: true, size: 1024 }),
    };
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      calls.push(path);
      if (path === "/api/panes") return [pane];
      if (path.includes("/screen")) return { lines: "raw screen line" };
      if (path.includes("/explorer/changed")) return { paths: ["src/a.ts", "README.md"] };
      if (path.includes("/explorer/file")) {
        const u = new URL(path, "http://x");
        const p = u.searchParams.get("path") ?? "";
        const f = files[p]!;
        return u.searchParams.get("tail") === "1" ? { ...f, tail: true, truncated: true, text: "last line\n" } : f;
      }
      if (path.includes("/explorer")) {
        const u = new URL(path, "http://x");
        return dirs[u.searchParams.get("path") ?? ""]!;
      }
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
    return { app, calls, press, files };
  }

  test("it lists the project's folders and changed files, opens folders and files, filters, reads the end and returns to the screen", async () => {
    const { app, calls, press, files } = setup();
    await app.poll();
    await press("enter");
    const opened = app.mode;
    expect(opened.k).toBe("pane");
    expect(plain(renderApp(app).join("\n"))).toContain("f files");

    await press("f");
    expect(app.mode.k).toBe("explorer");
    expect(calls).toContain("/api/panes/rx%3Aa1b2c3/explorer");
    expect(calls).toContain("/api/panes/rx%3Aa1b2c3/explorer/changed");
    let screen = plain(renderApp(app).join("\n"));
    expect(screen).toContain("Explorer");
    expect(screen).toContain("api work · em-pi");
    expect(screen).toContain("src/");
    expect(screen).toContain("README.md ●");
    expect(screen).toContain("blob.bin");

    // A filter narrows the folder and Enter opens the row it leaves.
    await press("/");
    await press("s", "r", "c");
    screen = plain(renderApp(app).join("\n"));
    expect(screen).toContain("src/");
    expect(screen).not.toContain("README.md");
    await press("enter");
    expect(calls.at(-2)).toBe("/api/panes/rx%3Aa1b2c3/explorer?path=src");
    screen = plain(renderApp(app).join("\n"));
    expect(screen).toContain("em-pi / src");
    expect(screen).toContain("../");
    expect(screen).toContain("a.ts ●");
    expect(screen).toContain("sub/");

    // Enter opens a file; scrolling, the end, and the tail toggle.
    await press("enter");
    expect(calls.at(-1)).toBe("/api/panes/rx%3Aa1b2c3/explorer/file?path=src%2Fa.ts");
    screen = plain(renderApp(app).join("\n"));
    expect(screen).toContain("src/a.ts");
    expect(screen).toContain("line 1");
    expect(screen).not.toContain("line 40");
    await press("G");
    expect(plain(renderApp(app).join("\n"))).toContain("line 40");
    await press("g");
    expect(plain(renderApp(app).join("\n"))).toContain("line 1");
    await press("t");
    expect(calls.at(-1)).toBe("/api/panes/rx%3Aa1b2c3/explorer/file?path=src%2Fa.ts&tail=1");
    screen = plain(renderApp(app).join("\n"));
    expect(screen).toContain("last line");
    expect(screen).toContain("last 200 KB");

    // q leaves the file for its folder; u steps up to the root; q returns to the screen as it is now.
    await press("q");
    expect(app.mode.k).toBe("explorer");
    if (app.mode.k === "explorer") expect(app.mode.file).toBeNull();
    expect(plain(renderApp(app).join("\n"))).toContain("a.ts ●");
    await press("u");
    expect(calls.at(-2)).toBe("/api/panes/rx%3Aa1b2c3/explorer");
    expect(plain(renderApp(app).join("\n"))).toContain("api work · em-pi");
    await press("q");
    expect(app.mode).toBe(opened);
    expect(calls.some((c) => c.startsWith("/api/panes/rx%3Aa1b2c3/screen"))).toBe(true);
    expect(plain(renderApp(app).join("\n"))).toContain("raw screen line");

    // A binary file says so rather than drawing its bytes.
    await press("f");
    await press("/");
    await press("b", "l", "o", "b");
    await press("enter");
    screen = plain(renderApp(app).join("\n"));
    expect(screen).toContain("Binary file");
    expect(files["blob.bin"]!.binary).toBe(true);
    await press("q");
    await press("esc");
    expect(plain(renderApp(app).join("\n"))).toContain("blob.bin");
  });

  test("the folder list shows the strip of the pane it belongs to, and an open file does not", async () => {
    const { app, press } = setup();
    Object.assign(pane, { status: "working", busy: true, tool: { name: "bash", text: "run the tests" }, activity: [], subs: [], jobs: [] });
    try {
      await app.poll();
      await press("enter", "f");
      expect(plain(renderApp(app).join("\n"))).toContain("bash run the tests");
      await press("/", "b", "l", "o", "b", "enter", "enter");
      expect(plain(renderApp(app).join("\n"))).toContain("Binary file");
      expect(plain(renderApp(app).join("\n"))).not.toContain("bash run the tests");
    } finally {
      for (const k of ["busy", "tool", "activity", "subs", "jobs"]) delete (pane as unknown as Record<string, unknown>)[k];
      pane.status = "idle";
    }
  });
});

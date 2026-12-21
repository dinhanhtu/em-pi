import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findInProject } from "../explorer-find.ts";
import { NEWEST_LIMIT, newestInProject } from "../explorer-newest.ts";
import { listExplorerDir, MAX_EXPLORER_BYTES, readExplorerFile, resolveExplorerDownload } from "../explorer-fs.ts";
import { handleExplorer } from "../explorer-routes.ts";
import { absolutePath, entriesForPath, explorerCrumbs, explorerRecentKey, explorerFileHref, explorerScrollKey, filterExplorerEntries, isImagePath, isMarkdownPath, parentDirPath, recentFileChips, soleChildDir, sortExplorerEntries, splitFileName } from "../web/src/explorerLogic.ts";

let root = "";
let outside = "";

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "empi-explorer-"));
  outside = mkdtempSync(join(tmpdir(), "empi-explorer-out-"));
  writeFileSync(join(outside, "secret.txt"), "top secret\n");
  mkdirSync(join(outside, "secretdir"));
  writeFileSync(join(outside, "secretdir", "inner.txt"), "hidden\n");

  mkdirSync(join(root, "src", "nested"), { recursive: true });
  mkdirSync(join(root, ".hidden-dir"));
  writeFileSync(join(root, "README.md"), "# Hello\n");
  writeFileSync(join(root, "alpha.ts"), "export const a = 1;\n");
  writeFileSync(join(root, ".gitignore"), "dist/\n");
  writeFileSync(join(root, "src", "index.ts"), "console.log('hi');\n");
  writeFileSync(join(root, "src", "nested", "big.txt"), "x".repeat(MAX_EXPLORER_BYTES + 128));
  writeFileSync(join(root, "src", "bin.dat"), new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]));
  symlinkSync(join(outside, "secret.txt"), join(root, "escape-file.txt"));
  symlinkSync(join(outside, "secretdir"), join(root, "escape-dir"));
  symlinkSync(join(root, "src"), join(root, "src-link"));
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

describe("explorer filesystem", () => {
  test("lists folders first then files alphabetically, including dotfiles", () => {
    const res = listExplorerDir(root);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.path).toBe("");
    const dirs = res.entries.filter((e) => e.kind === "dir").map((e) => e.name);
    const files = res.entries.filter((e) => e.kind === "file").map((e) => e.name);
    expect(dirs).toEqual([".hidden-dir", "src", "src-link"]);
    expect(files).toContain("README.md");
    expect(files).toContain(".gitignore");
    expect(files).toContain("alpha.ts");
  });

  test("navigates into subfolders and follows symlinks that stay inside the project", () => {
    const sub = listExplorerDir(root, "src");
    expect(sub.ok).toBe(true);
    if (!sub.ok) return;
    expect(sub.path).toBe("src");
    expect(sub.entries.map((e) => e.path)).toEqual(["src/nested", "src/bin.dat", "src/index.ts"]);

    const linked = listExplorerDir(root, "src-link");
    expect(linked.ok).toBe(true);
  });

  test("refuses traversal outside the project root and escaping symlinks", async () => {
    for (const bad of ["..", "../etc", "src/../../etc", "/etc/passwd", "a\0b", "escape-dir"]) {
      expect(listExplorerDir(root, bad)).toMatchObject({ ok: false });
    }
    for (const bad of ["", "..", "../secret.txt", "/etc/passwd", "escape-file.txt", "escape-dir/inner.txt", "src"]) {
      expect(await readExplorerFile(root, bad)).toMatchObject({ ok: false });
    }
  });

  test("reads text files, truncates large files at 200 KB, and flags binary files", async () => {
    const ok = await readExplorerFile(root, "src/index.ts");
    expect(ok).toMatchObject({ ok: true, name: "index.ts", binary: false, truncated: false, text: "console.log('hi');\n" });

    const big = await readExplorerFile(root, "src/nested/big.txt");
    expect(big).toMatchObject({ ok: true, binary: false, truncated: true });
    if (big.ok) expect(big.text.length).toBe(MAX_EXPLORER_BYTES);

    const bin = await readExplorerFile(root, "src/bin.dat");
    expect(bin).toMatchObject({ ok: true, binary: true, text: "", truncated: false });
  });

  test("reads the last 200 KB of a long file from a whole line, and the whole of a short one", async () => {
    const lines = Array.from({ length: 30000 }, (_, i) => `line ${i}`);
    writeFileSync(join(root, "long.log"), lines.join("\n") + "\n");
    const tail = await readExplorerFile(root, "long.log", true);
    expect(tail).toMatchObject({ ok: true, truncated: true, tail: true });
    if (tail.ok) {
      expect(tail.text.endsWith("line 29999\n")).toBe(true);
      expect(tail.text.startsWith("line ")).toBe(true);
      expect(tail.text.length).toBeLessThanOrEqual(MAX_EXPLORER_BYTES);
    }
    expect(await readExplorerFile(root, "long.log")).toMatchObject({ tail: false, text: expect.stringMatching(/^line 0\n/) });
    expect(await readExplorerFile(root, "src/index.ts", true)).toMatchObject({ truncated: false, tail: false, text: "console.log('hi');\n" });
  });
});

describe("explorer download", () => {
  test("resolves a plain file, even a binary one, to its real path and size", () => {
    const out = resolveExplorerDownload(root, "src/bin.dat");
    expect(out.ok).toBe(true);
    if (out.ok) expect([out.name, out.size]).toEqual(["bin.dat", 6]);
  });

  test("refuses folders, missing files, traversal and symlinks leaving the project", () => {
    expect(resolveExplorerDownload(root, "src")).toMatchObject({ ok: false, status: 400 });
    expect(resolveExplorerDownload(root, "nope.apk")).toMatchObject({ ok: false, status: 404 });
    expect(resolveExplorerDownload(root, "../x")).toMatchObject({ ok: false, status: 400 });
    expect(resolveExplorerDownload(root, "escape-file.txt")).toMatchObject({ ok: false, status: 404 });
  });
});

describe("explorer route guards", () => {
  test("requires auth token and rejects invalid pane ids", async () => {
    const unauth = await handleExplorer(new Request("http://localhost/api/panes/%251/explorer"), new URL("http://localhost/api/panes/%251/explorer"), "secret");
    expect(unauth?.status).toBe(401);

    const badId = await handleExplorer(
      new Request("http://localhost/api/panes/bad!id/explorer", { headers: { authorization: "Bearer secret" } }),
      new URL("http://localhost/api/panes/bad!id/explorer"),
      "secret",
    );
    expect(badId?.status).toBe(400);

    const other = await handleExplorer(new Request("http://localhost/api/panes/%251/git"), new URL("http://localhost/api/panes/%251/git"), null);
    expect(other).toBeNull();
  });
});

describe("explorer pure logic", () => {
  test("builds breadcrumbs and parent paths", () => {
    expect(explorerCrumbs("em-pi", "")).toEqual([{ label: "em-pi", path: "" }]);
    expect(explorerCrumbs("em-pi", "mobile/web/src")).toEqual([
      { label: "em-pi", path: "" },
      { label: "mobile", path: "mobile" },
      { label: "web", path: "mobile/web" },
      { label: "src", path: "mobile/web/src" },
    ]);
    expect(parentDirPath("")).toBeNull();
    expect(parentDirPath("mobile")).toBe("");
    expect(parentDirPath("mobile/web")).toBe("mobile");
  });

  test("the copied path joins the project folder and the file once", () => {
    expect(absolutePath("/home/me/em-pi", "mobile/a.ts")).toBe("/home/me/em-pi/mobile/a.ts");
    expect(absolutePath("/", "a.ts")).toBe("/a.ts");
    expect(absolutePath("/home/me/em-pi/", "a.ts")).toBe("/home/me/em-pi/a.ts");
    expect(absolutePath("/home/me/em-pi", "")).toBe("/home/me/em-pi");
  });

  test("filters entries by words and splits file extensions", () => {
    const entries = [
      { name: "src", path: "src", kind: "dir" as const, size: 0, mtime: 1 },
      { name: "ExplorerView.tsx", path: "ExplorerView.tsx", kind: "file" as const, size: 100, mtime: 1 },
      { name: "README.md", path: "README.md", kind: "file" as const, size: 50, mtime: 1 },
    ];
    expect(filterExplorerEntries(entries, "view tsx").map((e) => e.name)).toEqual(["ExplorerView.tsx"]);
    expect(splitFileName("ExplorerView.tsx")).toEqual({ stem: "ExplorerView", ext: ".tsx" });
    expect(splitFileName(".gitignore")).toEqual({ stem: ".gitignore", ext: "" });
    expect(splitFileName("Makefile")).toEqual({ stem: "Makefile", ext: "" });
    expect(explorerFileHref("/api/panes/%25a/explorer", "logs/run 1&2.txt", "download")).toBe("/api/panes/%25a/explorer/file?path=logs%2Frun%201%262.txt&download=1");
    expect(explorerFileHref("/b", "a.png", "inline")).toBe("/b/file?path=a.png&inline=1");
    expect(isMarkdownPath("README.md")).toBe(true);
    expect(isMarkdownPath("notes.markdown")).toBe(true);
    expect(isMarkdownPath("index.ts")).toBe(false);
    expect(isImagePath("shot.PNG")).toBe(true);
    expect(isImagePath("photo.jpeg")).toBe(true);
    expect(isImagePath("art.webp")).toBe(true);
    expect(isImagePath("logo.svg")).toBe(false);
    expect(isImagePath("index.ts")).toBe(false);
  });

  test("newest-first keeps folders on top and puts the latest change first in each group", () => {
    const e = (name: string, kind: "dir" | "file", mtime: number) => ({ name, path: name, kind, size: 0, mtime });
    const byName = [e("a-dir", "dir", 1), e("z-dir", "dir", 9), e("a.log", "file", 5), e("b.log", "file", 7), e("c.log", "file", 2)];
    expect(sortExplorerEntries(byName, "newest").map((x) => x.name)).toEqual(["z-dir", "a-dir", "b.log", "a.log", "c.log"]);
    expect(sortExplorerEntries(byName, "name")).toBe(byName);
    expect(byName[0]?.name).toBe("a-dir");
  });

  test("largest-first keeps folders on top by name and runs files from the biggest, equal sizes by name", () => {
    const e = (name: string, kind: "dir" | "file", size: number) => ({ name, path: name, kind, size, mtime: 0 });
    const byName = [e("a-dir", "dir", 0), e("z-dir", "dir", 0), e("a.log", "file", 5), e("b.log", "file", 90), e("c.log", "file", 5)];
    expect(sortExplorerEntries(byName, "largest").map((x) => x.name)).toEqual(["a-dir", "z-dir", "b.log", "a.log", "c.log"]);
  });

  test("keeps a folder's scroll place per pane and folder, and none while a file or a loading folder is shown", () => {
    expect(explorerScrollKey("p1", "src", false, true)).toBe("explorer:p1:src");
    expect(explorerScrollKey("p1", "", false, true)).not.toBe(explorerScrollKey("p2", "", false, true));
    expect(explorerScrollKey("p1", "src", true, true)).toBeNull();
    expect(explorerScrollKey("p1", "src", false, false)).toBeNull();
  });

  test("hides the listing of the folder just left until the tapped one has loaded", () => {
    const dir = {
      root: "/p", rootName: "p", path: "", truncated: false,
      entries: [{ name: "src", path: "src", kind: "dir" as const, size: 0, mtime: 1 }],
    };
    expect(entriesForPath(dir, "", "").map((e) => e.name)).toEqual(["src"]);
    expect(entriesForPath(dir, "", "src")).toEqual([]);
    expect(entriesForPath(null, null, "")).toEqual([]);
  });
});

describe("explorer find", () => {
  test("finds a file in a nested folder by name, any case, and a folder by name", () => {
    const res = findInProject(root, "INDEX");
    expect(res.ok && res.matches.map((m) => m.path)).toEqual(["src/index.ts"]);
    const dirs = findInProject(root, "nested");
    expect(dirs.ok && dirs.matches[0]).toEqual({ path: "src/nested", name: "nested", kind: "dir" });
  });

  test("every word must be in the path, and a name that holds them all comes before one that only matches through its folder", () => {
    const res = findInProject(root, "nested big");
    expect(res.ok && res.matches.map((m) => m.path)).toEqual(["src/nested/big.txt"]);
    const byName = findInProject(root, "src");
    expect(byName.ok && byName.matches[0]!.path).toBe("src");
  });

  test("never follows a symlink, so nothing outside the project is listed", () => {
    for (const q of ["secret", "inner", "escape"]) {
      const res = findInProject(root, q);
      expect(res.ok && res.matches).toEqual([]);
    }
  });

  test("skips build and dependency folders and refuses an empty query", () => {
    mkdirSync(join(root, "node_modules", "pkg"), { recursive: true });
    writeFileSync(join(root, "node_modules", "pkg", "needle.js"), "");
    const res = findInProject(root, "needle");
    expect(res.ok && res.matches).toEqual([]);
    expect(findInProject(root, "  ").ok).toBe(false);
  });
});

describe("sole child folder", () => {
  const dir = (entries: { name: string; kind: "dir" | "file" }[], truncated = false) =>
    ({ root: "/r", rootName: "r", path: "a", truncated, entries: entries.map((e) => ({ ...e, path: `a/${e.name}`, size: 0, mtime: 0 })) });

  test("a folder holding only one folder is stepped into", () => {
    expect(soleChildDir(dir([{ name: "b", kind: "dir" }]))).toBe("a/b");
  });

  test("a file beside it, a lone file, an empty folder or a cut listing stays put", () => {
    expect(soleChildDir(dir([{ name: "b", kind: "dir" }, { name: "x.ts", kind: "file" }]))).toBeNull();
    expect(soleChildDir(dir([{ name: "x.ts", kind: "file" }]))).toBeNull();
    expect(soleChildDir(dir([]))).toBeNull();
    expect(soleChildDir(dir([{ name: "b", kind: "dir" }], true))).toBeNull();
  });
});

describe("recent file chips", () => {
  test("only the newest few, by file name", () => {
    const chips = recentFileChips(["a/one.ts", "two.md", "b/three.ts", "four.ts", "five.ts", "six.ts"]);
    expect(chips.map((c) => c.label)).toEqual(["one.ts", "two.md", "three.ts", "four.ts", "five.ts"]);
    expect(chips[0]!.path).toBe("a/one.ts");
  });

  test("two files of one name show their folders so the chips differ", () => {
    expect(recentFileChips(["web/index.ts", "mobile/index.ts", "README.md"]).map((c) => c.label)).toEqual(["web/index.ts", "mobile/index.ts", "README.md"]);
  });
});

describe("recent files key", () => {
  test("two panes of one project share a list; another project and the not-yet-loaded view do not", () => {
    expect(explorerRecentKey("/home/me/app")).toBe(explorerRecentKey("/home/me/app"));
    expect(explorerRecentKey("/home/me/app")).not.toBe(explorerRecentKey("/home/me/other"));
    expect(explorerRecentKey(null)).not.toBe(explorerRecentKey("/home/me/app"));
  });
});

describe("explorer newest", () => {
  test("lists the last written files first, build output included, and leaves caches and other folders' links out", () => {
    const dir = mkdtempSync(join(tmpdir(), "empi-newest-"));
    try {
      const put = (rel: string, ageSec: number) => {
        mkdirSync(join(dir, rel, ".."), { recursive: true });
        writeFileSync(join(dir, rel), "x");
        const t = (Date.now() - ageSec * 1000) / 1000;
        utimesSync(join(dir, rel), t, t);
      };
      put("src/old.ts", 3600);
      put("app/build/outputs/apk/release/app-release.apk", 10);
      put("app/build/intermediates/noise.class", 1);
      put("node_modules/pkg/index.js", 1);
      put(".git/HEAD", 1);
      symlinkSync(join(outside, "secret.txt"), join(dir, "link.txt"));
      const res = newestInProject(dir);
      expect(res.ok && res.files.map((f) => f.path)).toEqual(["app/build/outputs/apk/release/app-release.apk", "src/old.ts"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("a query keeps only files whose path holds every word, any case, and still takes the newest of those", () => {
    const dir = mkdtempSync(join(tmpdir(), "empi-newest-"));
    try {
      const put = (rel: string, at: number) => {
        mkdirSync(join(dir, rel, ".."), { recursive: true });
        writeFileSync(join(dir, rel), "x");
        utimesSync(join(dir, rel), at, at);
      };
      put("src/a.ts", 3_000_000);
      put("app/build/outputs/apk/release/App-Release.APK", 1_000_000);
      put("app/build/outputs/apk/debug/app-debug.apk", 2_000_000);
      const apks = newestInProject(dir, " apk ");
      expect(apks.ok && apks.files.map((f) => f.path)).toEqual(["app/build/outputs/apk/debug/app-debug.apk", "app/build/outputs/apk/release/App-Release.APK"]);
      const both = newestInProject(dir, "RELEASE apk");
      expect(both.ok && both.files.map((f) => f.name)).toEqual(["App-Release.APK"]);
      const none = newestInProject(dir, "zzz");
      expect(none.ok && none.files).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("keeps only the newest twelve of many files", () => {
    const dir = mkdtempSync(join(tmpdir(), "empi-newest-"));
    try {
      for (let i = 0; i < 30; i++) {
        writeFileSync(join(dir, `f${i}.txt`), "x");
        utimesSync(join(dir, `f${i}.txt`), 1_000_000 + i, 1_000_000 + i);
      }
      const res = newestInProject(dir);
      expect(res.ok && res.files.map((f) => f.name)).toEqual(Array.from({ length: NEWEST_LIMIT }, (_, i) => `f${29 - i}.txt`));
      expect(newestInProject(join(dir, "missing")).ok).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

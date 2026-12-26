import { describe, expect, test } from "bun:test";
import type { ExplorerEntry } from "../web/src/explorerLogic.ts";
import type { Api } from "../tui/api.ts";
import { copyExplorerTarget, explorerTarget } from "../tui/explorer-copy.ts";

const entry = (path: string, kind: ExplorerEntry["kind"]): ExplorerEntry => ({ name: path.split("/").pop()!, path, kind, size: 0, mtime: 0 });
const folder = { root: "/w/em-pi/", path: "src", entries: [entry("src/a.ts", "file"), entry("src/sub", "dir")], filter: "", file: null, sel: 1 };

function fakeApi(url: string | null, calls: string[] = []): Api {
  return { get: async (p: string) => (calls.push(p), { url }) } as unknown as Api;
}

describe("explorerTarget", () => {
  test("is the open file, else the chosen row, and nothing on `..` or in an empty folder", () => {
    expect(explorerTarget(folder)).toBe("/w/em-pi/src/a.ts");
    expect(explorerTarget({ ...folder, sel: 2 })).toBe("/w/em-pi/src/sub");
    expect(explorerTarget({ ...folder, sel: 0, filter: "" })).toBeNull();
    expect(explorerTarget({ ...folder, entries: [] })).toBeNull();
    expect(explorerTarget({ ...folder, file: { path: "src/b.ts" } as never })).toBe("/w/em-pi/src/b.ts");
  });
});

describe("copyExplorerTarget", () => {
  test("y copies the path without asking the server", async () => {
    const copied: string[] = [];
    const calls: string[] = [];
    const note = await copyExplorerTarget(fakeApi(null, calls), { ...folder, sel: 1 }, false, (s) => copied.push(s));
    expect(copied).toEqual(["/w/em-pi/src/a.ts"]);
    expect(calls).toEqual([]);
    expect(note.bad).toBe(false);
  });
  test("L copies the link the files host gives, and says so when there is none", async () => {
    const copied: string[] = [];
    const calls: string[] = [];
    const ok = await copyExplorerTarget(fakeApi("https://files.example/em-pi/src/a.ts", calls), { ...folder, sel: 1 }, true, (s) => copied.push(s));
    expect(calls).toEqual(["/api/file-link?path=%2Fw%2Fem-pi%2Fsrc%2Fa.ts"]);
    expect(copied).toEqual(["https://files.example/em-pi/src/a.ts"]);
    expect(ok.bad).toBe(false);
    const none = await copyExplorerTarget(fakeApi(null), { ...folder, sel: 1 }, true, (s) => copied.push(s));
    expect(none.bad).toBe(true);
    expect(copied).toHaveLength(1);
  });
  test("nothing is copied when nothing is chosen", async () => {
    const copied: string[] = [];
    const note = await copyExplorerTarget(fakeApi("x"), { ...folder, entries: [] }, true, (s) => copied.push(s));
    expect(note.bad).toBe(true);
    expect(copied).toEqual([]);
  });
});

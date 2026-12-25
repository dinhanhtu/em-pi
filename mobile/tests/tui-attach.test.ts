import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { attachKey, attachRefusal, localPath, startAttach, uploadFor, withAttached } from "../tui/attach.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const dir = mkdtempSync(join(tmpdir(), "attach-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const rexPane = { paneId: "rx:a1b2c3", agent: "omp", name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane;

function setup() {
  const uploads: { path: string; size: number; type: string }[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? [rexPane] : path.includes("/screen") ? { lines: "" } : { gates: [], runs: [] })) as typeof api.get;
  api.upload = (async (path: string, bytes: Uint8Array, type: string) => (uploads.push({ path, size: bytes.length, type }), { ok: true, path: "/cache/uploads/notes.md" })) as typeof api.upload;
  const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(5));
  };
  return { app, uploads, press };
}

describe("Attach a file from the text client", () => {
  test("a picture goes to /image, anything else to /file with its name", () => {
    expect(uploadFor("/a/b/shot.PNG")).toMatchObject({ route: "image", type: "image/png" });
    expect(uploadFor("/a/b/my notes.md").route).toBe("file?name=my%20notes.md");
  });

  test("the typed path is read like a shell would: quotes off, ~ expanded", () => {
    expect(localPath("'/tmp/a b.txt'")).toBe("/tmp/a b.txt");
    expect(localPath("~/x.md")).toMatch(/\/x\.md$/);
    expect(localPath("x.md", "/w")).toBe("/w/x.md");
  });

  test("a missing file, a folder and an empty file are refused before any upload", () => {
    writeFileSync(join(dir, "empty.txt"), "");
    expect(attachRefusal(join(dir, "nope.txt"), uploadFor("nope.txt"))).toContain("No such file");
    expect(attachRefusal(dir, uploadFor(dir))).toContain("not a file");
    expect(attachRefusal(join(dir, "empty.txt"), uploadFor("empty.txt"))).toContain("empty");
  });

  test("the path goes after what was typed", () => {
    expect(withAttached("", "/u/f.md")).toBe("@/u/f.md");
    expect(withAttached("read this ", "/u/f.md")).toBe("read this @/u/f.md");
  });

  test("Enter on an empty box cancels", () => {
    expect(attachKey(startAttach(), "enter")).toBe("cancel");
  });

  test("on a rex pane, a puts @path in the message box without sending it", async () => {
    const file = join(dir, "notes.md");
    writeFileSync(file, "hello");
    const { app, uploads, press } = setup();
    await app.poll();
    await press("enter");
    await press("a");
    expect(renderApp(app).map(plain).join("\n")).toContain("Attach file:");
    await press(...[...file], "enter");
    await Bun.sleep(30);
    expect(uploads).toEqual([{ path: "/api/panes/rx%3Aa1b2c3/file?name=notes.md", size: 5, type: "application/octet-stream" }]);
    expect(renderApp(app).map(plain).join("\n")).toContain("@/cache/uploads/notes.md");
  });
});

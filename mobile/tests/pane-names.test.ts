import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MAX_NAME, MAX_PANE_NAMES, PaneNameStore, cleanName, usePaneNames } from "../pane-names.ts";
import { handlePaneName } from "../pane-name-routes.ts";
import { paneKey } from "../pane-pins.ts";
import { listPanes } from "../tmux.ts";
import { paneTitle } from "../web/src/logic.ts";

const dirs: string[] = [];
const store = (): [PaneNameStore, string] => {
  const dir = mkdtempSync(join(tmpdir(), "empi-panenames-"));
  dirs.push(dir);
  const file = join(dir, "pane-names.json");
  return [new PaneNameStore(file), file];
};
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));
const live = (...keys: string[]) => new Set(keys);

describe("cleanName", () => {
  test("trims, clears on empty or null, and refuses what is not a short plain name", () => {
    expect(cleanName("  api server ")).toBe("api server");
    expect(cleanName("   ")).toBeNull();
    expect(cleanName(null)).toBeNull();
    expect(cleanName("x".repeat(MAX_NAME))).toBe("x".repeat(MAX_NAME));
    for (const bad of ["x".repeat(MAX_NAME + 1), "a\nb", "tab\there", "\u0007", 5, {}, undefined]) expect(cleanName(bad)).toBeUndefined();
  });
});

describe("PaneNameStore", () => {
  test("a name survives a restart of the dashboard, is replaced by the next one, and clears", () => {
    const [a, file] = store();
    a.set("1%1", "api", live("1%1"));
    expect(new PaneNameStore(file).nameOf("1%1")).toBe("api");
    a.set("1%1", "api v2", live("1%1"));
    expect(new PaneNameStore(file).nameOf("1%1")).toBe("api v2");
    a.set("1%1", null, live("1%1"));
    expect(new PaneNameStore(file).nameOf("1%1")).toBeNull();
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });
  test("names of panes tmux no longer lists are dropped, so a number reused later does not inherit one", () => {
    const [s] = store();
    s.set("1%1", "old", live("1%1"));
    s.set("1%2", "new", live("1%2"));
    expect(s.nameOf("1%1")).toBeNull();
    expect(s.nameOf("1%2")).toBe("new");
  });
  test("a full store refuses a new name but still renames an existing one", () => {
    const [s] = store();
    const keys = Array.from({ length: MAX_PANE_NAMES }, (_, i) => `1%${i}`);
    for (const k of keys) expect(s.set(k, "n", new Set(keys))).toBe(true);
    expect(s.set("1%999", "one too many", new Set([...keys, "1%999"]))).toBe(false);
    expect(s.set(keys[0]!, "renamed", new Set(keys))).toBe(true);
    expect(s.nameOf(keys[0]!)).toBe("renamed");
  });
  test("a damaged or hand-edited file is read as far as it makes sense", () => {
    const [, file] = store();
    writeFileSync(file, JSON.stringify({ "1%1": "ok", "1%2": 7, "1%3": "bad\nname", "1%4": "" }));
    const s = new PaneNameStore(file);
    expect([s.nameOf("1%1"), s.nameOf("1%2"), s.nameOf("1%3"), s.nameOf("1%4")]).toEqual(["ok", null, null, null]);
    writeFileSync(file, "not json");
    expect(new PaneNameStore(file).nameOf("1%1")).toBeNull();
  });
});

describe("paneTitle", () => {
  test("the given name, else the project folder", () => {
    expect(paneTitle({ name: "api", cwd: "/home/u/em-pi" })).toBe("api");
    expect(paneTitle({ name: null, cwd: "/home/u/em-pi" })).toBe("em-pi");
    expect(paneTitle({ cwd: "/home/u/em-pi" })).toBe("em-pi");
  });
});

const hasTmux = Bun.which("tmux") !== null;
const SESSION = `emtest-name-${process.pid}`;
const sh = (cmd: string[]) => Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" }).stdout.toString().trim();

describe.skipIf(!hasTmux)("POST /api/panes/:id/name", () => {
  const dir = mkdtempSync(join(tmpdir(), "empi-namesroute-"));
  const names = new PaneNameStore(join(dir, "n.json"));
  let paneId = "";
  let key = "";
  beforeAll(async () => {
    usePaneNames(names);
    sh(["tmux", "new-session", "-d", "-s", SESSION, "cat"]);
    paneId = sh(["tmux", "list-panes", "-t", SESSION, "-F", "#{pane_id}"]);
    key = paneKey((await listPanes()).find((p) => p.paneId === paneId)!);
  });
  afterAll(() => {
    usePaneNames(null);
    sh(["tmux", "kill-session", "-t", SESSION]);
    rmSync(dir, { recursive: true, force: true });
  });
  const post = async (id: string, body: unknown, auth = "Bearer tok") => {
    const u = new URL(`http://dash.test/api/panes/${encodeURIComponent(id)}/name`);
    const r = await handlePaneName(new Request(u.href, { method: "POST", headers: { authorization: auth, "content-type": "application/json" }, body: JSON.stringify(body) }), u, "tok");
    return { status: r!.status, json: (await r!.json()) as Record<string, unknown> };
  };

  test("names the pane, returns the trimmed name, and null clears it", async () => {
    expect(await post(paneId, { name: "  build box " })).toEqual({ status: 200, json: { ok: true, name: "build box" } });
    expect(names.nameOf(key)).toBe("build box");
    expect(await post(paneId, { name: null })).toEqual({ status: 200, json: { ok: true, name: null } });
    expect(names.nameOf(key)).toBeNull();
  });
  test("a bad name, a bad id, a missing pane and no sign-in change nothing", async () => {
    expect((await post(paneId, { name: "x".repeat(41) })).status).toBe(400);
    expect((await post(paneId, {})).status).toBe(400);
    expect((await post("nope", { name: "a" })).status).toBe(400);
    expect((await post("%999999", { name: "a" })).status).toBe(404);
    expect((await post(paneId, { name: "a" }, "Bearer wrong")).status).toBe(401);
    expect(names.nameOf(key)).toBeNull(); // none of those left a name behind
  });
});

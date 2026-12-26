import { describe, expect, test } from "bun:test";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { fetchImages, saveImage } from "../tui/pane-images.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (paneId: string, agent: Pane["agent"]): Pane => ({ paneId, agent, name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false }) as unknown as Pane;
const png = new Uint8Array([137, 80, 78, 71]);

function setup(entries: unknown[], agent: Pane["agent"] = "omp") {
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => {
    if (path === "/api/panes") return [pane("rx:a1b2c3", agent)];
    if (path.endsWith("/session")) return { id: "s1" };
    if (path.startsWith("/api/sessions/")) return { entries, cursor: null };
    return path.includes("/screen") ? { lines: "" } : { gates: [], runs: [] };
  }) as typeof api.get;
  api.bytes = (async () => ({ bytes: png, type: "image/png" })) as typeof api.bytes;
  const app = new App(api, () => ({ w: 100, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(10));
  };
  return { api, app, press };
}

const msg = (id: string, ...images: string[]) => ({ id, ts: "", kind: "user", text: "", images });

describe("a pane's recent pictures", () => {
  test("the list is a repeated picture is listed once, and the cursor starts on the last", async () => {
    const { api } = setup([msg("1", "/api/blobs/aa"), msg("2", "/api/blobs/bb", "/api/blobs/aa")]);
    const r = await fetchImages(api, "rx:a1b2c3");
    expect(r).toEqual({ urls: ["/api/blobs/aa", "/api/blobs/bb"], sel: 1 });
  });

  test("a session without pictures says so", async () => {
    const { api } = setup([msg("1")]);
    expect(await fetchImages(api, "rx:a1b2c3")).toEqual({ note: "This session has no pictures." });
  });

  test("saving writes the bytes under a name from the url, with the extension of the type the server gave", async () => {
    const { api } = setup([]);
    const dir = await mkdtemp(join(tmpdir(), "pi-"));
    const path = await saveImage(api, "/api/blobs/abc", dir);
    expect(path).toBe(join(dir, "api-blobs-abc.png"));
    expect(new Uint8Array(await readFile(path))).toEqual(png);
  });

  test("I in an open rex pane lists them, and Esc returns to the pane", async () => {
    const { app, press } = setup([msg("1", "/api/blobs/aa")]);
    await app.poll();
    await press("enter", "I");
    await Bun.sleep(20);
    expect(app.mode.k).toBe("images");
    expect(renderApp(app).map(plain).join("\n")).toContain("blobs/aa");
    await press("esc");
    expect(app.mode.k).toBe("pane");
  });

  test("I in a pane with no pictures stays in the pane and gives the reason", async () => {
    const { app, press } = setup([msg("1")]);
    await app.poll();
    await press("enter", "I");
    await Bun.sleep(20);
    expect(app.mode.k).toBe("pane");
    expect(renderApp(app).map(plain).join("\n")).toContain("no pictures");
  });
});

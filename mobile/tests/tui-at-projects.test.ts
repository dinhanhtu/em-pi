import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { atRows, atTab } from "../tui/at-projects.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (paneId: string): Pane => ({ paneId, agent: "omp", name: paneId, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false }) as unknown as Pane;
const projects = [{ name: "notes", git: false }, { name: "em-pi", git: true }, { name: "raspberry-pi-3b", git: true, open: 1 }];

interface Setup { app: App; reads: () => number; screen: () => string }

function setup(listing: () => unknown): Setup {
  let reads = 0;
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => {
    if (path === "/api/projects") return (reads++, listing());
    return path === "/api/panes" ? [pane("rx:abc12")] : path.includes("/screen") ? { lines: "screen" } : { gates: [], runs: [] };
  }) as typeof api.get;
  api.post = (async () => ({ ok: true })) as typeof api.post;
  const app = new App(api, () => ({ w: 100, h: 20 }), () => {});
  return { app, reads: () => reads, screen: () => renderApp(app).map(plain).join("\n") };
}

async function openBox(s: Setup) {
  await s.app.poll();
  s.app.key("enter");
  await Bun.sleep(20);
  s.app.key("i");
}

/** Keys are handled asynchronously, so each one settles before the next is pressed. */
async function type(app: App, text: string): Promise<void> {
  for (const c of text) (app.key(c), await Bun.sleep(2));
}

describe("@project in a message box", () => {
  test("Tab finishes only an @ that ends the text, with the first project the phone would offer", () => {
    expect(atTab("ask to @r", projects)).toBe("ask to @raspberry-pi-3b ");
    expect(atTab("ask to @", projects)).toBe("ask to @raspberry-pi-3b ");
    expect(atTab("ask to @em-pi run it", projects)).toBeNull();
    expect(atTab("ask to @em-pi", projects)).toBeNull(); // already whole
    expect(atRows([], 80)).toEqual([]);
    expect(atRows([projects[1]!], 80)[0]).toBe("Project \u203a @em-pi  \u00b7 Tab finishes the first");
    expect(atRows([projects[1]!], 20)[0]!.length).toBe(19);
  });

  test("a rex pane's box lists the folders after the first @, reads them once, and Tab finishes the name", async () => {
    const s = setup(() => ({ projects }));
    await openBox(s);
    expect(s.app.mode).toMatchObject({ k: "pane", id: "rx:abc12", typing: "" });
    await type(s.app, "ask to @e");
    await Bun.sleep(20);
    expect(s.screen()).toContain("Project › @em-pi");
    await type(s.app, "m"); // the list is kept: no second read
    expect(s.reads()).toBe(1);
    s.app.key("tab");
    await Bun.sleep(5);
    expect((s.app.mode as { typing: string }).typing).toBe("ask to @em-pi ");
    expect(s.screen()).not.toContain("Tab finishes");
    await type(s.app, "run the tests");
    expect((s.app.mode as { typing: string }).typing).toBe("ask to @em-pi run the tests");
  });

  test("a server that cannot list the folders offers nothing and is asked again at the next @", async () => {
    let fail = true;
    const s = setup(() => { if (fail) throw new Error("down"); return { projects }; });
    await openBox(s);
    await type(s.app, "@e");
    await Bun.sleep(20);
    expect(s.screen()).not.toContain("Project ›");
    s.app.key("tab");
    await Bun.sleep(5);
    expect((s.app.mode as { typing: string }).typing).toBe("@e");
    fail = false;
    await type(s.app, " @e");
    await Bun.sleep(20);
    expect(s.reads()).toBe(2);
    expect(s.screen()).toContain("Project › @em-pi");
  });
});

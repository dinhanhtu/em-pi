import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { BADGE_EVERY_MS, badgeNote, readConsoleBadge } from "../tui/console-badge.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (paneId: string): Pane => ({ paneId, agent: "omp", name: paneId, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false }) as unknown as Pane;

function setup(pending: { n: number | "fail" }) {
  const asked: string[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => {
    if (path.endsWith("/console/badge")) {
      asked.push(path);
      if (pending.n === "fail") throw new Error("down");
      return { ok: true, pending: pending.n };
    }
    return path === "/api/panes" ? [pane("rx:abc12")] : path.includes("/screen") ? { lines: "screen" } : { gates: [], runs: [] };
  }) as typeof api.get;
  api.post = (async () => ({ ok: true })) as typeof api.post;
  const app = new App(api, () => ({ w: 120, h: 20 }), () => {});
  return { app, api, asked, screen: () => renderApp(app).map(plain).join("\n") };
}

describe("the finished-commands count on an open pane", () => {
  test("words the count as the phone's chip title does, and says nothing for none", () => {
    expect(badgeNote({ pending: 1, at: 0 })).toBe("1 finished command · ~ reads");
    expect(badgeNote({ pending: 2, at: 0 })).toBe("2 finished commands · ~ reads");
    expect(badgeNote({ pending: 0, at: 0 })).toBe("");
    expect(badgeNote(undefined)).toBe("");
  });

  test("a fresh count is kept, an old one is asked again, and a failed read keeps the last", async () => {
    const pending = { n: 3 as number | "fail" };
    const { api, asked } = setup(pending);
    const first = await readConsoleBadge(api, "rx:abc12", undefined, 1000);
    expect(first).toEqual({ pending: 3, at: 1000 });
    expect(asked).toEqual(["/api/panes/rx%3Aabc12/console/badge"]);
    expect(await readConsoleBadge(api, "rx:abc12", first, 1000 + BADGE_EVERY_MS - 1)).toBe(first);
    expect(asked).toHaveLength(1);
    pending.n = "fail";
    expect(await readConsoleBadge(api, "rx:abc12", first, 1000 + BADGE_EVERY_MS)).toEqual({ pending: 3, at: 1000 + BADGE_EVERY_MS });
  });

  test("a rex pane shows the count after its title, and it goes once the commands are read", async () => {
    const pending = { n: 2 as number | "fail" };
    const { app, screen } = setup(pending);
    await app.poll();
    app.key("enter");
    await Bun.sleep(20);
    expect(app.mode).toMatchObject({ k: "pane", id: "rx:abc12" });
    expect(screen()).toContain("2 finished commands · ~ reads");
    pending.n = 0;
    (app.mode as { consoleBadge?: { at: number } }).consoleBadge!.at = 0; // the five seconds have passed
    await app.peek();
    expect(screen()).not.toContain("finished command");
  });
});

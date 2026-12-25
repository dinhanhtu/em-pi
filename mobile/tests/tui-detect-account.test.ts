import { describe, expect, test } from "bun:test";
import type { Pane, PaneAccount } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { canAsk, detectAccount, detectedNote } from "../tui/detect-account.ts";

const pane = (agent: string | null): Pane => ({ paneId: "%1", target: "0:1.1", session: "0", windowName: "w", command: "node", cwd: "/work/em-pi", focused: false, isOmp: agent === "omp", agent, nested: false, busy: false, status: "idle", lastChange: Date.now() }) as Pane;
const account = (over: Partial<PaneAccount> = {}): PaneAccount => ({ agent: "omp", provider: null, account: null, windows: [], fetchedAt: null, canDetect: true, ...over });

describe("asking omp which account it uses", () => {
  const posts: { path: string; body: unknown }[] = [];
  let agent: string | null = "omp";
  let acc: PaneAccount = account();
  const make = () => {
    const api = new Api("http://x", null);
    const routes: Record<string, () => unknown> = {
      "/api/panes": () => [pane(agent)],
      "/api/gates": () => ({ gates: [] }),
      "/api/routines": () => ({ runs: [] }),
      "/api/panes/%251/screen": () => ({ lines: "hello" }),
      "/api/panes/%251/account": () => acc,
    };
    api.get = (async (path: string) => routes[path.split("?")[0]!]?.() ?? { ok: true }) as typeof api.get;
    api.post = (async (path: string, body: unknown) => {
      posts.push({ path, body });
      return { ok: true };
    }) as typeof api.post;
    return new App(api, () => ({ w: 120, h: 20 }), () => {});
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };
  const open = async () => {
    posts.length = 0;
    const app = make();
    await app.poll();
    await press(app, "enter");
    return app;
  };

  test("only an omp that has not published its account is asked, and the note says when it was", () => {
    expect(canAsk(account())).toBe(true);
    expect(canAsk(account({ canDetect: undefined }))).toBe(false);
    expect(canAsk(null)).toBe(false);
    expect(detectedNote(account())).toBeNull();
    expect(detectedNote(account({ detectedAt: 1_000_000 }), 1_000_000 + 3 * 60_000)).toBe("Asked omp 3m ago: it pinned this account to the session.");
  });

  test("D posts the question to the pane when omp can be asked", async () => {
    agent = "omp";
    acc = account();
    const app = await open();
    await press(app, "D");
    expect(posts).toEqual([{ path: "/api/panes/%251/detect-account", body: {} }]);
    expect(app.toast?.text).toContain("Asked omp");
  });

  test("D posts nothing when omp already says its account or the pane is not omp", async () => {
    agent = "omp";
    acc = account({ canDetect: undefined, detectedAt: Date.now() });
    let app = await open();
    await press(app, "D");
    expect(posts).toEqual([]);
    agent = "claude";
    acc = account();
    app = await open();
    await press(app, "D");
    expect(posts).toEqual([]);
  });

  test("a busy agent is waited out and a refusal is thrown", async () => {
    const api = new Api("http://x", null);
    let tries = 0;
    api.post = (async () => {
      if (++tries < 3) throw new Error("try again when it is idle");
      return { ok: true };
    }) as typeof api.post;
    expect(await detectAccount(api, "%1", { stopped: () => false, onWaiting: () => {}, wait: async () => {} })).toBe("done");
    expect(tries).toBe(3);
    api.post = (async () => {
      throw new Error("omp is not running here.");
    }) as typeof api.post;
    await expect(detectAccount(api, "%1", { stopped: () => false, onWaiting: () => {}, wait: async () => {} })).rejects.toThrow("not running");
  });
});

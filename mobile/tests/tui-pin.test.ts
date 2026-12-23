import { describe, expect, test } from "bun:test";
import type { Pane, PaneAccount } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { pinAccount, pinKey, startPin } from "../tui/pin.ts";
import { renderApp } from "../tui/render.ts";

const pane = (agent: string | null): Pane => ({ paneId: "%1", target: "0:1.1", session: "0", windowName: "w", command: "node", cwd: "/work/em-pi", focused: false, isOmp: agent === "omp", agent, nested: false, busy: false, status: "idle", lastChange: Date.now() }) as Pane;
const win = (key: string, remaining: number) => ({ key, remaining }) as PaneAccount["windows"][number];
const account = (over: Partial<PaneAccount> = {}): PaneAccount => ({
  agent: "omp",
  provider: "anthropic",
  account: "b@x.com",
  windows: [],
  fetchedAt: null,
  pinChoices: [
    { value: "a@x.com", label: "a@x.com", windows: [win("5h", 97.2), win("7d", 29)] },
    { value: "b@x.com", label: "b@x.com", windows: [win("5h", 10)] },
    { value: "c@x.com", label: "c@x.com", windows: [] },
  ],
  ...over,
});

describe("pinning an omp pane to an account", () => {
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

  test("the picker starts on the account the pane uses and wraps both ways", () => {
    const box = startPin(acc)!;
    expect(box.sel).toBe(1);
    pinKey(box, "down");
    pinKey(box, "tab");
    expect(box.sel).toBe(0);
    pinKey(box, "up");
    expect(box.sel).toBe(2);
    expect(pinKey(box, "enter")).toEqual({ account: "c@x.com" });
    expect(pinKey(box, "esc")).toBe("cancel");
    expect(startPin(account({ pinChoices: [] }))).toBeNull();
    expect(startPin(account({ pinChoices: undefined }))).toBeNull();
  });

  test("P shows the account with what is left, Enter posts the choice and nothing is posted before", async () => {
    posts.length = 0;
    const app = make();
    await app.poll();
    await press(app, "enter", "P");
    const shown = renderApp(app).join("\n");
    expect(shown).toContain("b@x.com · 5h 10%");
    expect(shown).toContain("(2/3)");
    expect(posts).toEqual([]);
    await press(app, "up", "enter");
    expect(posts).toEqual([{ path: "/api/panes/%251/pin-account", body: { account: "a@x.com" } }]);
    expect(app.toast).toEqual({ text: "Pinned a@x.com.", bad: false });
    expect(app.mode).toMatchObject({ k: "pane", id: "%1" });
    expect((app.mode as { pin?: unknown }).pin).toBeUndefined();
  });

  test("Esc closes the picker without posting", async () => {
    posts.length = 0;
    const app = make();
    await app.poll();
    await press(app, "enter", "P", "esc");
    expect(posts).toEqual([]);
    expect((app.mode as { pin?: unknown }).pin).toBeUndefined();
  });

  test("a pane without an omp or without accounts to choose says so and opens nothing", async () => {
    agent = "claude";
    let app = make();
    await app.poll();
    await press(app, "enter", "P");
    expect(app.toast?.bad).toBe(true);
    expect((app.mode as { pin?: unknown }).pin).toBeUndefined();
    agent = "omp";
    acc = account({ pinChoices: undefined });
    app = make();
    await app.poll();
    await press(app, "enter", "P");
    expect(app.toast?.bad).toBe(true);
    expect((app.mode as { pin?: unknown }).pin).toBeUndefined();
    acc = account();
  });

  test("a busy agent is waited out and a refusal is thrown", async () => {
    const api = new Api("http://x", null);
    let tries = 0;
    api.post = (async () => {
      if (++tries < 3) throw new Error("try again when it is idle");
      return { ok: true };
    }) as typeof api.post;
    expect(await pinAccount(api, "%1", "a@x.com", { stopped: () => false, onWaiting: () => {}, wait: async () => {} })).toBe("done");
    expect(tries).toBe(3);
    api.post = (async () => {
      throw new Error("That account is not one omp is signed in with.");
    }) as typeof api.post;
    await expect(pinAccount(api, "%1", "z@x.com", { stopped: () => false, onWaiting: () => {}, wait: async () => {} })).rejects.toThrow("not one omp");
  });
});

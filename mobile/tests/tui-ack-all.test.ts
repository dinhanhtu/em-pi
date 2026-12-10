import { describe, expect, test } from "bun:test";
import type { GateItem, Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { okAll, okAllHint } from "../tui/ack-all.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";

const gate = (id: string, options: string[] = ["ok"]): GateItem =>
  ({ id, title: `Question ${id}`, routine: "r", status: "open", created: new Date().toISOString(), min: 1, multi: false, options: options.map((o) => ({ id: o, label: o })) }) as unknown as GateItem;

describe("OK all in the text client", () => {
  test("only questions that ask for an OK are answered, each with ok, and the hint shows from two of them", async () => {
    const gates = [gate("a"), gate("b", ["approve", "deny"]), gate("c")];
    const sent: { path: string; body: unknown }[] = [];
    const r = await okAll(gates, async (path, body) => void sent.push({ path, body }));
    expect(sent).toEqual([{ path: "/api/gates/a/answer", body: { selected: ["ok"] } }, { path: "/api/gates/c/answer", body: { selected: ["ok"] } }]);
    expect(r).toEqual({ text: "Answered 2 questions.", bad: false });
    expect(okAllHint(gates)).toBe(" · O OK all 2");
    expect(okAllHint([gate("a"), gate("b", ["approve", "deny"])])).toBe("");
  });

  test("a refusal stops there and says why; fewer than two answers nothing", async () => {
    const sent: string[] = [];
    const r = await okAll([gate("a"), gate("b"), gate("c")], async (path) => {
      sent.push(path);
      if (path.includes("/b/")) throw new Error("Already answered.");
    });
    expect(sent.length).toBe(2);
    expect(r).toEqual({ text: "Already answered.", bad: true });
    const none: string[] = [];
    expect((await okAll([gate("a")], async (p) => void none.push(p))).bad).toBe(true);
    expect(none).toEqual([]);
  });

  test("O in the Inbox answers them, refreshes, and the footer offers the key", async () => {
    let open = [gate("a"), gate("b")];
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => ({ "/api/panes": [] as Pane[], "/api/gates": { gates: open }, "/api/routines": { runs: [] } })[path.split("?")[0]!] ?? { ok: true }) as typeof api.get;
    api.post = (async (path: string) => {
      open = open.filter((g) => !path.includes(`/${g.id}/`));
      return { ok: true };
    }) as typeof api.post;
    const app = new App(api, () => ({ w: 100, h: 20 }), () => {});
    await app.poll();
    app.key("tab");
    await Bun.sleep(5);
    expect(renderApp(app).join("\n")).toContain("O OK all 2");
    app.key("O");
    await Bun.sleep(20);
    expect(app.toast?.text).toBe("Answered 2 questions.");
    expect(app.gates).toEqual([]);
    expect(renderApp(app).join("\n")).not.toContain("OK all");
  });
});

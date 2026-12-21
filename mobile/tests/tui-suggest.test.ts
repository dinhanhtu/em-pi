import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";
import { nextOffer, paneSuggestion, sendSuggestion } from "../tui/suggest.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (ghost: string | null, busy = false): Pane =>
  ({ paneId: "rx:a1b2c3", agent: "omp", busy, status: busy ? "working" : "idle", ghost, name: null, cwd: "/w/em-pi", pinnedAt: null, watching: false }) as unknown as Pane;

function setup(panes: Pane[]) {
  const sent: { path: string; body: unknown }[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? panes : path.includes("/screen") ? { lines: "the agent's screen" } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string, body: unknown) => (sent.push({ path, body }), { ok: true })) as typeof api.post;
  const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(0));
  };
  return { app, sent, press };
}

describe("the message an agent suggests", () => {
  test("only an idle agent that offers one, without the mode note it carries", () => {
    expect(paneSuggestion(pane("[mode: chat, under 100 words] run the tests"))).toBe("run the tests");
    expect(paneSuggestion(pane("● Chat run the tests"))).toBe("run the tests"); // omp's own chip, as its input box shows it
    expect(paneSuggestion(pane("  "))).toBeNull();
    expect(paneSuggestion(pane(null))).toBeNull();
    expect(paneSuggestion(pane("run the tests", true))).toBeNull(); // a busy agent's box is its own
    expect(paneSuggestion(undefined)).toBeNull();
  });

  test("it is sent to the pane's own send route, and the reply says what went", async () => {
    const api = new Api("http://x", "t");
    let at = "";
    api.post = (async (path: string) => ((at = path), { ok: true })) as typeof api.post;
    expect(await sendSuggestion(api, "rx:a1b2c3", "run the tests")).toBe("Sent: run the tests");
    expect(at).toBe("/api/panes/rx%3Aa1b2c3/send");
  });

  test("an open pane offers it under the screen, below nothing but the box, and s sends it", async () => {
    const { app, sent, press } = setup([pane("[mode: chat, under 100 words] run the tests")]);
    await app.poll();
    await press("enter");
    const shown = renderApp(app).map(plain);
    expect(shown.join("\n")).toContain("run the tests · s sends it");
    expect(shown.join("\n")).toContain("the agent's screen");
    await press("s");
    expect(sent).toEqual([{ path: "/api/panes/rx%3Aa1b2c3/send", body: { text: "run the tests" } }]);
    expect(app.toast).toEqual({ text: "Sent: run the tests", bad: false });
  });

  test("a suggestion longer than the row wraps in full, keeps its hint, and the screen keeps its height", async () => {
    const long = "ignore them in .gitignore, then next: show the pane name on the text client list too and wrap it";
    const short = setup([pane("run the tests")]);
    await short.app.poll();
    await short.press("enter");
    const height = renderApp(short.app).length;
    const { app, press } = setup([pane(long)]);
    (app as unknown as { size: () => { w: number; h: number } }).size = () => ({ w: 40, h: 20 });
    await app.poll();
    await press("enter");
    const shown = renderApp(app).map(plain);
    expect(shown).toHaveLength(height);
    expect(shown.join(" ").replace(/\s+/g, " ")).toContain("show the pane name on the text client list too and wrap it");
    expect(shown.join("\n")).toContain("s sends it");
    expect(shown.filter((r) => /^[↵ ] (ignore|then|list|show)/.test(r) || r.startsWith("↵")).length).toBeGreaterThan(1);
    expect(shown.every((r) => [...r].length <= 40)).toBe(true);
  });

  test("s with nothing suggested sends nothing, and a letter still opens the message box", async () => {
    const { app, sent, press } = setup([pane(null)]);
    await app.poll();
    await press("enter");
    expect(renderApp(app).map(plain).join("\n")).not.toContain("s sends it");
    await press("s");
    expect(sent).toEqual([]);
    await press("i");
    if (app.mode.k === "pane") expect(app.mode.typing).toBe("");
  });
});
describe("sending the offer from the Panes list", () => {
  test("s sends the selected pane's suggestion without opening it, and the row shows what s will send", async () => {
    const { app, sent, press } = setup([pane("run the tests")]);
    await app.poll();
    expect(plain(renderApp(app).join("\n"))).toContain("s run the tests");
    expect(plain(renderApp(app).join("\n"))).toContain("s send");
    await press("s");
    expect(sent).toEqual([{ path: "/api/panes/rx%3Aa1b2c3/send", body: { text: "run the tests" } }]);
    expect(app.mode.k).toBe("list");
  });

  test("s on a pane with nothing suggested sends nothing and says so", async () => {
    const { app, sent, press } = setup([pane(null)]);
    await app.poll();
    await press("s");
    expect(sent).toEqual([]);
    expect(app.toast?.bad).toBe(true);
  });
});

describe("walking the Panes list by its offers", () => {
  const at = (id: string, ghost: string | null, busy = false): Pane => ({ ...pane(ghost, busy), paneId: id, cwd: `/w/${id}`, status: busy ? "working" : "idle" }) as Pane;

  test("nextOffer skips panes with nothing to send, passes the current row, and wraps round", () => {
    const rows = [at("a", "go"), at("b", null), at("c", "busy one", true), at("d", "ship it")];
    expect(nextOffer(rows, 0)).toBe(3);
    expect(nextOffer(rows, 3)).toBe(0);
    expect(nextOffer(rows, 1)).toBe(3);
    expect(nextOffer([at("a", null), at("b", null)], 0)).toBe(-1);
    expect(nextOffer([at("a", "only")], 0)).toBe(0);
    expect(nextOffer([], 0)).toBe(-1);
  });

  test("S moves the cursor to the next offer, the hint offers it only while one exists, and s then sends that pane's", async () => {
    const { app, sent, press } = setup([at("a", null), at("b", "run the tests"), at("c", null)]);
    await app.poll();
    expect(plain(renderApp(app).join("\n"))).toContain("S next offer");
    await press("S");
    expect(app.selectedOffer()).toBe("run the tests");
    await press("s");
    expect(sent).toEqual([{ path: "/api/panes/b/send", body: { text: "run the tests" } }]);
  });

  test("S with no offer anywhere says so and leaves the cursor", async () => {
    const { app, press } = setup([at("a", null), at("b", null)]);
    await app.poll();
    expect(plain(renderApp(app).join("\n"))).not.toContain("S next offer");
    await press("S");
    expect(app.toast).toEqual({ text: "No pane has a suggested message.", bad: true });
    expect(app.sel.panes).toBe(0);
  });

  test("S in an open pane opens the next pane with an offer, and says so when only this one has any", async () => {
    const { app, sent, press } = setup([at("a", "run the tests"), at("b", null), at("c", "ship it")]);
    await app.poll();
    await press("enter");
    expect(app.mode).toMatchObject({ k: "pane", id: "a" });
    expect(plain(renderApp(app).join("\n"))).toContain("S next offer");
    await press("s", "S");
    expect(app.mode).toMatchObject({ k: "pane", id: "c" });
    expect(app.sel.panes).toBe(2);
    await press("s");
    expect(sent.map((x) => x.path)).toEqual(["/api/panes/a/send", "/api/panes/c/send"]);
  });

  test("S in the only pane that offers one leaves it open and the hint does not offer S", async () => {
    const { app, press } = setup([at("a", "run the tests"), at("b", null)]);
    await app.poll();
    await press("enter", "S");
    expect(app.mode).toMatchObject({ k: "pane", id: "a" });
    expect(app.toast).toEqual({ text: "No other pane has a suggested message.", bad: true });
    expect(plain(renderApp(app).join("\n"))).not.toContain("S next offer");
  });
});

describe("a dropped connection", () => {
  test("a read that hit a stale kept-alive socket is retried once; a send is not", async () => {
    const real = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      if (calls === 1) throw new Error("The socket connection was closed unexpectedly.");
      return Response.json({ ok: true, panes: [] });
    }) as unknown as typeof fetch;
    try {
      expect(await new Api("http://x", "t").get<{ ok: boolean; panes: unknown[] }>("/api/panes")).toEqual({ ok: true, panes: [] });
      calls = 0;
      await expect(new Api("http://x", "t").post("/api/panes/a/send", { text: "x" })).rejects.toThrow("Lost the connection");
      expect(calls).toBe(1);
    } finally {
      globalThis.fetch = real;
    }
  });

  test("reads as the server being away, not as Bun's socket message", async () => {
    const real = globalThis.fetch;
    globalThis.fetch = (async () => { throw new Error("The socket connection was closed unexpectedly. For more information, pass `verbose: true`"); }) as unknown as typeof fetch;
    try {
      await expect(new Api("http://x", "t").get("/api/panes")).rejects.toThrow("Lost the connection to the server");
    } finally {
      globalThis.fetch = real;
    }
  });
});

import { describe, expect, test } from "bun:test";
import type { Approval, Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { answerApproval, approvalChoice, readApproval } from "../tui/approval.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const dialog = { id: "d1", question: "Run rm -rf build?", detail: "rm -rf build", options: ["Approve", "Always", "Deny"] } as unknown as Approval;
const pane = { paneId: "rx:a1b2c3", agent: "omp", name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane;

function setup(open: { approval: Approval | null }) {
  const posts: { path: string; body: unknown }[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? [pane] : path.endsWith("/approval") ? open : path.includes("/screen") ? { lines: "screen" } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string, body: unknown) => (posts.push({ path, body }), { ok: true })) as typeof api.post;
  const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(5));
  };
  return { app, api, posts, press };
}

describe("Answering an agent's permission dialog", () => {
  test("a number names the row; the first approves and a Deny row denies", () => {
    expect(approvalChoice(dialog, "1")).toBe("approve");
    expect(approvalChoice(dialog, "2")).toBe(1);
    expect(approvalChoice(dialog, "3")).toBe("deny");
    expect(approvalChoice(dialog, "4")).toBeNull();
    expect(approvalChoice(dialog, "y")).toBeNull();
  });

  test("the dialog just answered stays hidden for a moment, then comes back if it is still there", async () => {
    const { api } = setup({ approval: dialog });
    const done = await answerApproval(api, "rx:a1b2c3", dialog, "approve", 1000);
    expect((await readApproval(api, "rx:a1b2c3", "omp", done, 2000)).shown).toBeNull();
    expect((await readApproval(api, "rx:a1b2c3", "omp", done, 6000)).shown).toBe(dialog);
  });

  test("a pane without a dialog agent never asks the server", async () => {
    const { api } = setup({ approval: dialog });
    expect((await readApproval(api, "rx:a1b2c3", null)).shown).toBeNull();
  });

  test("an open rex pane shows the dialog and a key answers it with the dialog's id", async () => {
    const { app, posts, press } = setup({ approval: dialog });
    await app.poll();
    await press("enter");
    await Bun.sleep(20);
    const text = renderApp(app).map(plain).join("\n");
    expect(text).toContain("Run rm -rf build?");
    expect(text).toContain("1 Approve");
    await press("3");
    expect(posts[0]).toEqual({ path: "/api/panes/rx%3Aa1b2c3/approval", body: { id: "d1", choice: "deny" } });
    expect(renderApp(app).map(plain).join("\n")).not.toContain("Run rm -rf build?");
  });
});

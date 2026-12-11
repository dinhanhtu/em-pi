// The model route without a real agent: the name is checked before any pane is looked at, a pane with no agent is
// refused, and the route wants the token. The happy path (typing `/model <name>` into a live omp) is checked by hand:
// omp's status line moves to the new model and its context window with it.

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handlePaneModel, handlePanesModel, paneModel } from "../pane-model.ts";

const hasTmux = Bun.which("tmux") !== null;
const dir = mkdtempSync(join(tmpdir(), "pane-model-"));
const SESSION = `emtest-model-${process.pid}`;
const sh = (cmd: string[]) => Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" }).stdout.toString().trim();
let idlePid = "";

beforeAll(async () => {
  if (!hasTmux) return;
  sh(["tmux", "new-session", "-d", "-s", SESSION, "-x", "120", "-y", "30", "sleep 600"]);
  await Bun.sleep(500);
  idlePid = sh(["tmux", "list-panes", "-s", "-t", SESSION, "-F", "#{pane_id}"]).split("\n")[0]!;
});

afterAll(() => {
  if (hasTmux) sh(["tmux", "kill-session", "-t", SESSION]);
  rmSync(dir, { recursive: true, force: true });
});

describe("changing a pane's model", () => {
  test("the name is one shell-safe word, checked before the pane", async () => {
    expect(await paneModel("%999999", "omp; id")).toMatchObject({ ok: false, status: 400 });
    expect(await paneModel("%999999", "")).toMatchObject({ ok: false, status: 400 });
    expect(await paneModel("%999999", "--model")).toMatchObject({ ok: false, status: 400 });
  });

  test("a valid name on a pane that does not exist is a 404, not a 400", async () => {
    if (!hasTmux) return;
    expect(await paneModel("%999999", "sonnet")).toMatchObject({ ok: false, status: 404 });
  });

  test("a pane with no agent is refused, so nothing is typed into it", async () => {
    if (!hasTmux) return;
    expect(await paneModel(idlePid, "sonnet")).toMatchObject({ ok: false, status: 403 });
  });

  test("the route needs the token and a JSON body", async () => {
    if (!hasTmux) return;
    const call = (body: string, auth: string | null) => {
      const url = `http://x/api/panes/${encodeURIComponent(idlePid)}/model`;
      return handlePaneModel(new Request(url, { method: "POST", headers: { ...(auth ? { authorization: auth } : {}), "content-type": "application/json" }, body }), new URL(url), "t");
    };
    expect((await call(JSON.stringify({ model: "sonnet" }), null))!.status).toBe(401);
    expect((await call(JSON.stringify({ model: "sonnet" }), "Bearer wrong"))!.status).toBe(401);
    expect((await call("not json", "Bearer t"))!.status).toBe(400);
    expect((await call(JSON.stringify({ model: "a b" }), "Bearer t"))!.status).toBe(400);
  });
});

describe("changing several panes' models at once", () => {
  const call = (body: string, auth: string | null = "Bearer t") =>
    handlePanesModel(
      new Request("http://x/api/panes/model", { method: "POST", headers: { ...(auth ? { authorization: auth } : {}), "content-type": "application/json" }, body }),
      new URL("http://x/api/panes/model"),
      "t",
    );

  test("the route needs the token and a well-formed body", async () => {
    expect((await call(JSON.stringify({ model: "sonnet", panes: ["%1"] }), null))!.status).toBe(401);
    expect((await call(JSON.stringify({ model: "sonnet", panes: ["%1"] }), "Bearer wrong"))!.status).toBe(401);
    expect((await call("not json"))!.status).toBe(400);
    expect((await call(JSON.stringify({ model: "sonnet" })))!.status).toBe(400);
    expect((await call(JSON.stringify({ model: "sonnet", panes: [] })))!.status).toBe(400);
    expect((await call(JSON.stringify({ model: "sonnet", panes: ["../etc"] })))!.status).toBe(400);
    expect((await call(JSON.stringify({ model: "a b", panes: ["%1"] })))!.status).toBe(400);
  });

  test("each pane answers for itself: a shell pane refuses, a missing pane 404s", async () => {
    if (!hasTmux) return; // no tmux: nothing to refuse or miss
    const res = await call(JSON.stringify({ model: "sonnet", panes: [idlePid, "%999999", idlePid] }));
    const body = (await res!.json()) as { ok: boolean; results: { paneId: string; ok: boolean; status?: number }[] };
    expect(body.ok).toBe(true);
    expect(body.results).toHaveLength(2); // a repeated pane is tried once
    expect(body.results).toMatchObject([
      { paneId: idlePid, ok: false, status: 403 },
      { paneId: "%999999", ok: false, status: 404 },
    ]);
  });
});
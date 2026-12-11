// The model route without a real agent: the name is checked before any pane is looked at, a pane with no agent is
// refused, and the route wants the token. The happy path (typing `/model <name>` into a live omp) is checked by hand:
// omp's status line moves to the new model and its context window with it.

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handlePaneModel, paneModel } from "../pane-model.ts";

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
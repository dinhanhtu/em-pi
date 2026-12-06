import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { outputWatch } from "../busy.ts";
import { handleCompact } from "../compact.ts";

const hasTmux = Bun.which("tmux") !== null;
const dir = mkdtempSync(join(tmpdir(), "compact-"));
const SESSION = `emtest-compact-${process.pid}`;
const sh = (cmd: string[]) => Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" }).stdout.toString().trim();
const paneOf = (window: string) => sh(["tmux", "list-panes", "-t", `${SESSION}:${window}`, "-F", "#{pane_id}"]);
const screen = (paneId: string) => sh(["tmux", "capture-pane", "-p", "-t", paneId]);
const settle = () => Bun.sleep(400);

const post = (paneId: string, headers: Record<string, string> = { authorization: "Bearer tok" }) => {
  const u = new URL(`http://dash.test/api/panes/${encodeURIComponent(paneId)}/compact`);
  return handleCompact(new Request(u.href, { method: "POST", headers }), u, "tok").then(async (r) => ({ status: r!.status, json: (await r!.json()) as Record<string, unknown> }));
};

beforeAll(() => {
  if (!hasTmux) return;
  // `claude` is a copy of bash: the pane's command name is what makes it an agent, and it never reaches the real one.
  copyFileSync(Bun.which("bash")!, join(dir, "claude"));
  Bun.spawnSync(["chmod", "+x", join(dir, "claude")]);
  sh(["tmux", "new-session", "-d", "-s", SESSION, "-n", "agent", "-c", dir, `${join(dir, "claude")} --norc --noprofile -i`]);
  sh(["tmux", "new-window", "-t", SESSION, "-n", "plain", "-c", dir, "cat"]);
  // Prints a new line every 0.2 s using only builtins, so the pane's command stays `claude`: a working agent as far as its screen shows.
  const fifo = join(dir, "f");
  sh(["mkfifo", fifo]);
  sh(["tmux", "new-window", "-t", SESSION, "-n", "busy", "-c", dir, `${join(dir, "claude")} --norc --noprofile -c 'exec 3<>${fifo}; while :; do echo $RANDOM; read -t 0.2 -u 3; done'`]);
});
afterAll(() => {
  if (hasTmux) sh(["tmux", "kill-session", "-t", SESSION]);
  rmSync(dir, { recursive: true, force: true });
});

describe.skipIf(!hasTmux)("POST /api/panes/:id/compact", () => {
  test("an idle agent pane gets /compact typed and submitted", async () => {
    const id = paneOf("agent");
    outputWatch.forget(id); // other test files share the watch and may have seen another pane under this id
    await settle();
    expect(await post(id)).toEqual({ status: 200, json: { ok: true } });
    await settle();
    expect(screen(id)).toContain("/compact");
  });

  test("a working agent gets nothing typed, whatever the tap", async () => {
    const id = paneOf("busy");
    outputWatch.note(id, screen(id), Date.now()); // the list's polling would have been watching it
    await Bun.sleep(500);
    outputWatch.note(id, screen(id), Date.now());
    const r = await post(id);
    await settle();
    expect(r.status).toBe(409);
    expect(screen(id)).not.toContain("/compact");
  });

  test("a pane that is not an agent gets nothing typed", async () => {
    const id = paneOf("plain");
    const r = await post(id);
    await settle();
    expect(r.status).toBe(403);
    expect(screen(id)).not.toContain("/compact");
  });

  test("no sign-in, a bad id and a missing pane are refused", async () => {
    expect((await post(paneOf("agent"), {})).status).toBe(401);
    expect((await post("not-a-pane")).status).toBe(400);
    expect((await post("%999999")).status).toBe(404);
  });
});

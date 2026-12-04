import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BUSY_MS, OutputWatch } from "../busy.ts";
import { getScreen } from "../screen.ts";

describe("is the output still changing", () => {
  test("a pane seen for the first time is not busy, whatever is on it", () => {
    expect(new OutputWatch().note("%1", "thinking…", 1000)).toEqual({ busy: false, lastChange: 1000 });
  });

  test("a change makes it busy for 4 s, then it settles; the same output never does", () => {
    const w = new OutputWatch();
    w.note("%1", "a", 0);
    expect(w.note("%1", "a", 500).busy).toBe(false);
    expect(w.note("%1", "b", 1000)).toEqual({ busy: true, lastChange: 1000 });
    expect(w.note("%1", "b", 1000 + BUSY_MS - 1).busy).toBe(true);
    expect(w.note("%1", "b", 1000 + BUSY_MS)).toEqual({ busy: false, lastChange: 1000 });
  });

  test("changedAt is null until the output has changed once, then the time of the last change", () => {
    const w = new OutputWatch();
    expect(w.changedAt("%1")).toBeNull();
    w.note("%1", "a", 100);
    expect(w.changedAt("%1")).toBeNull();
    w.note("%1", "b", 200);
    w.note("%1", "b", 9000);
    expect(w.changedAt("%1")).toBe(200);
  });

  test("panes are tracked apart", () => {
    const w = new OutputWatch();
    w.note("%1", "a", 0);
    w.note("%2", "a", 0);
    expect(w.note("%1", "b", 100).busy).toBe(true);
    expect(w.note("%2", "a", 100).busy).toBe(false);
  });
});

const hasTmux = Bun.which("tmux") !== null;
const root = mkdtempSync(join(tmpdir(), "busy-"));
const SESSION = `emtest-busy-${process.pid}`;
const sh = (cmd: string[]) => Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" }).stdout.toString().trim();
let loud = "", quiet = "", plain = "";

beforeAll(async () => {
  if (!hasTmux) return;
  mkdirSync(join(root, "bin"));
  copyFileSync(Bun.which("bash")!, join(root, "bin", "claude")); // stands in for an agent: the pane's command is "claude", and it uses only builtins so it stays the pane's foreground process
  const env = `env PATH=${join(root, "bin")}:${process.env.PATH}`;
  sh(["tmux", "new-session", "-d", "-s", SESSION, "-x", "100", "-y", "20", `${env} claude -c 'exec 3<> <(:); while :; do echo $RANDOM; read -t 0.2 -u 3; done'`]);
  sh(["tmux", "new-window", "-t", SESSION, `${env} claude -c 'echo ready; exec 3<> <(:); read -u 3'`]);
  sh(["tmux", "new-window", "-t", SESSION, "sleep 600"]);
  await Bun.sleep(900);
  const panes = sh(["tmux", "list-panes", "-s", "-t", SESSION, "-F", "#{pane_id} #{pane_current_command}"]).split("\n").map((l) => l.split(" "));
  const agents = panes.filter((p) => p[1] === "claude"); // windows are listed in creation order
  loud = agents[0]?.[0] ?? "";
  quiet = agents[1]?.[0] ?? "";
  plain = panes.find((p) => p[1] === "sleep")?.[0] ?? "";
});
afterAll(() => {
  if (hasTmux) sh(["tmux", "kill-session", "-t", SESSION]);
  rmSync(root, { recursive: true, force: true });
});

describe.skipIf(!hasTmux)("the pane view says whether the agent is working", () => {
  test("an agent whose output keeps changing is busy from the second look; one that has gone quiet is not", async () => {
    const look = async (pane: string) => (await getScreen(pane, 20)) as { ok: true; busy: boolean };
    await look(loud);
    await look(quiet);
    await Bun.sleep(500);
    expect((await look(loud)).busy).toBe(true);
    expect((await look(quiet)).busy).toBe(false);
  });

  test("a pane with no agent is never busy", async () => {
    await getScreen(plain, 20);
    expect(await getScreen(plain, 20)).toMatchObject({ ok: true, busy: false });
  });
});

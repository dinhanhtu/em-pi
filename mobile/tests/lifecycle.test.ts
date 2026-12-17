import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { closeAgent, removeAnyPane, restartAgent } from "../lifecycle.ts";
import { handleApi } from "../routes.ts";

const hasTmux = Bun.which("tmux") !== null;
const dir = mkdtempSync(join(tmpdir(), "lifecycle-"));
const SESSION = `emtest-life-${process.pid}`;
const sh = (cmd: string[]) => Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" }).stdout.toString().trim();
const until = async (fn: () => boolean, ms = 5000) => {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await Bun.sleep(50)) if (fn()) return true;
  return fn();
};
const command = (pane: string) => sh(["tmux", "display-message", "-p", "-t", pane, "#{pane_current_command}"]);
const paneExists = (pane: string) => sh(["tmux", "list-panes", "-a", "-F", "#{pane_id}"]).split("\n").includes(pane);
const running = (sleeping: string) => sh(["pgrep", "-f", `^sleep ${sleeping}`]) !== "";
const ran = () => { try { return readFileSync(join(dir, "ran"), "utf8").trim().split("\n"); } catch { return []; } };

// Stand-ins for the agents on PATH in the scratch panes, so no real agent is touched: copies of bash named
// `claude` and `omp`, run as `claude -c '<script>' claude <flags>` so the flags are in their command line and
// the script's sleep is a child, to prove the whole job is stopped.
const bin = join(dir, "bin");
let shellPane = "", nvimPane = "", ownPane = "", busyPane = "";

beforeAll(async () => {
  if (!hasTmux) return;
  mkdirSync(bin);
  for (const name of ["claude", "omp"]) copyFileSync(Bun.which("bash")!, join(bin, name));
  const env = `env PATH=${bin}:${process.env.PATH}`;
  sh(["tmux", "new-session", "-d", "-s", SESSION, "-x", "120", "-y", "30", `${env} bash --norc --noprofile`]);
  sh(["tmux", "new-window", "-t", SESSION, `${env} nvim -u NONE -i NONE -c 'terminal omp -c "sleep 60.5; :"'`]);
  sh(["tmux", "new-window", "-t", SESSION, `${env} claude -c 'sleep 30.7; :'`]);
  sh(["tmux", "new-window", "-t", SESSION, "sleep 600"]);
  await Bun.sleep(1200);
  const panes = sh(["tmux", "list-panes", "-s", "-t", SESSION, "-F", "#{pane_id} #{pane_current_command}"]).split("\n");
  const find = (c: string) => panes.find((l) => l.endsWith(` ${c}`))?.split(" ")[0] ?? "";
  shellPane = find("bash");
  nvimPane = find("nvim");
  ownPane = find("claude");
  busyPane = find("sleep");
});
afterAll(() => {
  if (hasTmux) sh(["tmux", "kill-session", "-t", SESSION]);
  rmSync(dir, { recursive: true, force: true });
});

describe.skipIf(!hasTmux)("close and restart an agent in a pane", () => {
  test("restart stops the whole job and starts the same command line again, quoting kept", async () => {
    const script = `printf "%s|" "$@" >> ${dir}/ran; echo >> ${dir}/ran; sleep 30.123; :`;
    sh(["tmux", "send-keys", "-t", shellPane, `claude -c '${script}' claude --flag 'two words'`, "Enter"]);
    expect(await until(() => command(shellPane) === "claude")).toBe(true);
    const r = await restartAgent(shellPane);
    expect(r).toEqual({ ok: true, where: "terminal" });
    expect(await until(() => ran().length === 2)).toBe(true);
    expect(ran()).toEqual(["--flag|two words|", "--flag|two words|"]);
    expect(await until(() => command(shellPane) === "claude")).toBe(true);
    expect(sh(["pgrep", "-fc", "^sleep 30.123"])).toBe("1"); // the first job's child is gone, only the new one's runs
  });

  test("close ends it and the pane stays, at its shell prompt, with nothing left running", async () => {
    const r = await closeAgent(shellPane);
    expect(r).toEqual({ ok: true, paneClosed: false });
    expect(await until(() => command(shellPane) === "bash")).toBe(true);
    expect(running("30.123")).toBe(false);
  });

  test("resume and new session keep the permission flags, drop the opening prompt, and say --continue only for resume", async () => {
    const script = `sleep 30.123; :`;
    const typed = (extra: string) => sh(["tmux", "send-keys", "-t", shellPane, `clear; claude -c '${script}' claude --dangerously-skip-permissions --model opus 'secret prompt' ${extra}`, "Enter"]);
    const screen = () => sh(["tmux", "capture-pane", "-p", "-t", shellPane]);
    for (const [mode, tail] of [["resume", "--continue"], ["new", ""]] as const) {
      typed("");
      expect(await until(() => command(shellPane) === "claude")).toBe(true);
      expect(await restartAgent(shellPane, mode)).toEqual({ ok: true, where: "terminal" });
      const want = `claude --dangerously-skip-permissions --model opus${tail ? ` ${tail}` : ""}`;
      expect(await until(() => screen().split("\n").some((l) => l.endsWith(want)))).toBe(true);
      expect(screen().split("\n").filter((l) => l.includes("&& claude")).every((l) => !l.includes("secret"))).toBe(true); // the opening prompt is not replayed
      await until(() => command(shellPane) === "bash");
    }
  });

  test("an agent that is the pane's own process is not restarted, but can be closed", async () => {
    expect(await restartAgent(ownPane)).toMatchObject({ ok: false, status: 409 });
    expect(command(ownPane)).toBe("claude");
    expect(await closeAgent(ownPane)).toEqual({ ok: true, paneClosed: true });
    expect(await until(() => !paneExists(ownPane))).toBe(true);
  });

  test("an omp inside an nvim terminal is closed", async () => {
    expect(running("60.5")).toBe(true);
    expect(await closeAgent(nvimPane)).toEqual({ ok: true, paneClosed: false });
    expect(await until(() => !running("60.5"))).toBe(true);
  });

  test("a pane with no agent, or no pane, is refused and nothing is signalled", async () => {
    expect(await closeAgent(busyPane)).toMatchObject({ ok: false, status: 403 });
    expect(await restartAgent(busyPane)).toMatchObject({ ok: false, status: 403 });
    expect(await closeAgent("%999999")).toMatchObject({ ok: false, status: 404 });
    expect(running("600")).toBe(true);
  });

  test("remove closes a pane with no agent, and refuses a pane that is gone", async () => {
    const pane = sh(["tmux", "new-window", "-d", "-P", "-F", "#{pane_id}", "-t", SESSION, "sleep 601"]);
    expect(await until(() => running("601"))).toBe(true);
    expect(await removeAnyPane(pane)).toEqual({ ok: true });
    expect(await until(() => !paneExists(pane))).toBe(true);
    expect(await removeAnyPane(pane)).toMatchObject({ ok: false, status: 404 });
  });

  test("the routes need a write token", async () => {
    const ctx = { token: "t" } as Parameters<typeof handleApi>[2];
    for (const action of ["close", "restart"]) {
      const u = `http://x/api/panes/${encodeURIComponent(busyPane)}/${action}`;
      const res = await handleApi(new Request(u, { method: "POST", headers: { authorization: "Bearer wrong" } }), new URL(u), ctx);
      expect(res!.status).toBeGreaterThanOrEqual(401);
    }
  });
});

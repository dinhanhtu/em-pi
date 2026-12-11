import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchHost } from "../agents.ts";
import { LAUNCH_AGENTS, isLaunchAgent, isModelName, launchCommand, openAgent } from "../launch.ts";
import { handleApi } from "../routes.ts";

const hasTmux = Bun.which("tmux") !== null;
const dir = mkdtempSync(join(tmpdir(), "launch-"));
const SESSION = `emtest-launch-${process.pid}`;
const sh = (cmd: string[]) => Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" }).stdout.toString().trim();
const until = async (fn: () => boolean, ms = 4000) => {
  for (const t0 = Date.now(); Date.now() - t0 < ms; ) {
    if (fn()) return true;
    await Bun.sleep(50);
  }
  return fn();
};

// Stand-ins for the agents, first on PATH in the scratch panes, so nothing real ever starts.
const stubs = join(dir, "bin");
let shellPane = "";
let nvimPane = "";
let busyPane = "";

beforeAll(async () => {
  if (!hasTmux) return;
  Bun.spawnSync(["mkdir", "-p", stubs]);
  for (const name of ["omp", "agy", "claude"]) {
    writeFileSync(join(stubs, name), `#!/bin/sh\necho "${name} $*" >> ${dir}/ran\nexec -a ${name} bash -c "sleep 30; :"\n`);
    chmodSync(join(stubs, name), 0o755);
  }
  const env = `env PATH=${stubs}:${process.env.PATH}`;
  sh(["tmux", "new-session", "-d", "-s", SESSION, "-x", "120", "-y", "30", `${env} bash --norc --noprofile`]);
  sh(["tmux", "new-window", "-t", SESSION, `${env} nvim -u NONE -i NONE`]); // no plugins: no toggleterm
  sh(["tmux", "new-window", "-t", SESSION, "sleep 600"]);
  await Bun.sleep(700); // panes report their command only once exec'd
  const panes = sh(["tmux", "list-panes", "-s", "-t", SESSION, "-F", "#{pane_id} #{pane_current_command}"]).split("\n");
  const find = (cmd: string) => panes.find((l) => l.endsWith(` ${cmd}`))?.split(" ")[0] ?? "";
  shellPane = find("bash");
  nvimPane = find("nvim");
  busyPane = find("sleep");
});
afterAll(() => {
  if (hasTmux) sh(["tmux", "kill-session", "-t", SESSION]);
  rmSync(dir, { recursive: true, force: true });
});

describe("where an agent can be started", () => {
  test("only at a shell prompt or in nvim, never in another program or over a running agent", () => {
    expect(launchHost("zsh")).toBe("shell");
    expect(launchHost("bash")).toBe("shell");
    expect(launchHost("nvim")).toBe("nvim");
    for (const c of ["yazi", "htop", "ssh", "sleep", "omp", "claude", "agy"]) expect(launchHost(c)).toBeNull();
  });

  test("agents start with full permissions, and nothing else is accepted", () => {
    expect(LAUNCH_AGENTS.omp).toContain("--approval-mode=yolo");
    expect(LAUNCH_AGENTS.claude).toContain("--dangerously-skip-permissions");
    expect(LAUNCH_AGENTS.agy).toContain("--dangerously-skip-permissions");
    for (const bad of ["rm -rf /", "omp; id", "", undefined, 3, "__proto__"]) expect(isLaunchAgent(bad)).toBe(false);
  });

  test("a chosen model is one shell-safe word, passed as --model", () => {
    expect(launchCommand("omp", "alibaba-token-plan/qwen4-max")).toBe("omp --approval-mode=yolo --model alibaba-token-plan/qwen4-max");
    expect(launchCommand("claude", "opus")).toBe("claude --dangerously-skip-permissions --model opus");
    expect(launchCommand("agy")).toBe(LAUNCH_AGENTS.agy);
    for (const ok of ["sonnet", "gemini-4-hydrogen-high", "anthropic/claude-opus-5-5", "qwen3.8-max", "model:x@y+z"]) expect(isModelName(ok)).toBe(true);
    for (const bad of ["omp; id", "a b", "--model", "", "x`id`", "$(id)", undefined, 3]) expect(isModelName(bad)).toBe(false);
  });
});

describe.skipIf(!hasTmux)("open an agent in a pane", () => {
  test("at a shell, the full-permission command is typed and run", async () => {
    const r = await openAgent(shellPane, "claude");
    expect(r).toEqual({ ok: true, where: "terminal" });
    expect(await until(() => Bun.file(join(dir, "ran")).size > 0)).toBe(true);
    expect(readFileSync(join(dir, "ran"), "utf8")).toContain("claude --dangerously-skip-permissions");
  });

  test("a pane that now runs an agent is refused, so nothing is typed into it", async () => {
    await Bun.sleep(300);
    const r = await openAgent(shellPane, "omp");
    expect(r).toMatchObject({ ok: false, status: 409 });
    expect(readFileSync(join(dir, "ran"), "utf8")).not.toContain("omp");
  });

  test("another program's pane is refused", async () => {
    expect(await openAgent(busyPane, "agy")).toMatchObject({ ok: false, status: 403 });
  });

  test("in an nvim without toggleterm it says so instead of typing into nvim", async () => {
    const r = await openAgent(nvimPane, "omp");
    expect(r).toMatchObject({ ok: false, status: 502 });
    expect((r as { error: string }).error).toContain("toggleterm");
  });

  test("the route needs a write token and a known agent", async () => {
    const ctx = { token: "t" } as Parameters<typeof handleApi>[2];
    const call = (body: unknown, auth = "Bearer t") => handleApi(new Request(`http://x/api/panes/${encodeURIComponent(busyPane)}/open`, { method: "POST", headers: { authorization: auth, "content-type": "application/json" }, body: JSON.stringify(body) }), new URL(`http://x/api/panes/${encodeURIComponent(busyPane)}/open`), ctx);
    expect((await call({ agent: "rm" }))!.status).toBe(400);
    expect((await call({ agent: "omp", model: "omp; rm -rf /" }))!.status).toBe(400);
    expect((await call({ agent: "omp" }, "Bearer wrong"))!.status).toBeGreaterThanOrEqual(401);
  });
});

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { clearScreen } from "../clear.ts";
import { getScreen } from "../screen.ts";

const hasTmux = Bun.which("tmux") !== null;
const root = mkdtempSync(join(tmpdir(), "clear-"));
const SESSION = `emtest-clear-${process.pid}`;
const sh = (cmd: string[]) => Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" }).stdout.toString().trim();
const history = (pane: string) => Number(sh(["tmux", "display-message", "-p", "-t", pane, "#{history_size}"]));
const everything = (pane: string) => sh(["tmux", "capture-pane", "-p", "-S", "-", "-t", pane]);
let shell = "", agent = "", other = "", nested = "";

// Programs that print 100 numbered lines then wait; `omp` is a copy of bash so the pane's process is an agent.
const SCRIPT = ["for i in $(seq 1 100); do echo \"row $i\"; done", "exec 3<> <(:); read -u 3", ""].join("\n");

beforeAll(async () => {
  if (!hasTmux) return;
  mkdirSync(join(root, "bin"));
  copyFileSync(Bun.which("bash")!, join(root, "bin", "omp"));
  copyFileSync(Bun.which("bash")!, join(root, "bin", "watcher"));
  writeFileSync(join(root, "out.sh"), SCRIPT);
  const env = `env PATH=${join(root, "bin")}:${process.env.PATH}`;
  sh(["tmux", "new-session", "-d", "-s", SESSION, "-x", "80", "-y", "20", `${env} bash --norc -i -c 'seq 1 100; exec bash --norc -i'`]);
  sh(["tmux", "new-window", "-t", SESSION, `${env} omp ${join(root, "out.sh")}`]);
  sh(["tmux", "new-window", "-t", SESSION, `${env} watcher ${join(root, "out.sh")}`]);
  sh(["tmux", "new-window", "-t", SESSION, `${env} nvim -u NONE -i NONE -c 'terminal omp ${join(root, "out.sh")}' -c startinsert`]); // omp in an nvim terminal
  const panes = () => sh(["tmux", "list-panes", "-s", "-t", SESSION, "-F", "#{pane_id} #{pane_current_command}"]).split("\n").map((l) => l.split(" "));
  for (let t0 = Date.now(); Date.now() - t0 < 8000; await Bun.sleep(50)) {
    const now = panes();
    if (now.length === 4 && now.every(([id, cmd]) => cmd === "nvim" ? sh(["tmux", "capture-pane", "-p", "-t", id!]).includes("row 100") : history(id!) > 30)) break;
  }
  const now = panes();
  shell = now.find((p) => p[1] === "bash")?.[0] ?? "";
  agent = now.find((p) => p[1] === "omp")?.[0] ?? "";
  nested = now.find((p) => p[1] === "nvim")?.[0] ?? "";
  other = now.find((p) => p[1] === "watcher")?.[0] ?? "";
});
afterAll(() => {
  if (hasTmux) sh(["tmux", "kill-session", "-t", SESSION]);
  rmSync(root, { recursive: true, force: true });
});

describe.skipIf(!hasTmux)("clearing a pane's screen", () => {
  test("a pane at a shell prompt loses its old output, scrollback included", async () => {
    expect(everything(shell)).toMatch(/^5$/m);
    expect(await clearScreen(shell)).toEqual({ ok: true });
    expect(history(shell)).toBe(0);
    expect(everything(shell)).not.toMatch(/^5$/m);
  });

  test("an agent's pane loses its scrollback", async () => {
    expect(history(agent)).toBeGreaterThan(30);
    expect(await clearScreen(agent)).toEqual({ ok: true });
    expect(history(agent)).toBe(0);
  });

  test("an agent in an nvim terminal loses the lines scrolled out of the window", async () => {
    const text = async () => {
      const r = await getScreen(nested, 120);
      return r.ok ? r.lines : r.error;
    };
    expect(await text()).toContain("row 5\n");
    expect(await clearScreen(nested)).toEqual({ ok: true });
    const after = await text();
    expect(after).not.toContain("row 5\n");
    expect(after).toContain("row 100");
  });

  test("a pane running something else is left alone", async () => {
    const before = history(other);
    expect(await clearScreen(other)).toMatchObject({ ok: false, status: 403 });
    expect(history(other)).toBe(before);
  });

  test("a pane that does not exist is reported", async () => {
    expect(await clearScreen("%999999")).toMatchObject({ ok: false });
  });
});

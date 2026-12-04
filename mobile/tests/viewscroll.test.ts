import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolve } from "../screen.ts";
import { viewJump, viewScroll } from "../viewscroll.ts";

const hasTmux = Bun.which("tmux") !== null;
const root = mkdtempSync(join(tmpdir(), "viewscroll-"));
const SESSION = `emtest-view-${process.pid}`;
const sh = (cmd: string[]) => Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" }).stdout.toString().trim();
let nested = "";

// `omp` is a copy of bash so the pane has an agent; it prints 100 rows inside an nvim :terminal, then waits.
const SCRIPT = ["for i in $(seq 1 100); do echo \"row $i\"; done", "exec 3<> <(:); read -u 3", ""].join("\n");

beforeAll(async () => {
  if (!hasTmux) return;
  mkdirSync(join(root, "bin"));
  copyFileSync(Bun.which("bash")!, join(root, "bin", "omp"));
  writeFileSync(join(root, "out.sh"), SCRIPT);
  const env = `env PATH=${join(root, "bin")}:${process.env.PATH}`;
  sh(["tmux", "new-session", "-d", "-s", SESSION, "-x", "80", "-y", "20", `${env} nvim -u NONE -i NONE -c 'terminal omp ${join(root, "out.sh")}' -c startinsert`]);
  for (let t0 = Date.now(); Date.now() - t0 < 8000; await Bun.sleep(50)) {
    const pane = sh(["tmux", "list-panes", "-t", SESSION, "-F", "#{pane_id}"]);
    if (sh(["tmux", "capture-pane", "-p", "-t", pane]).includes("row 100")) {
      nested = pane;
      break;
    }
  }
});
afterAll(() => {
  if (hasTmux) sh(["tmux", "kill-session", "-t", SESSION]);
  rmSync(root, { recursive: true, force: true });
});

/** Nvim applies a jump on its next tick, so wait for the view to report it. */
const until = async (want: Partial<{ scrolled: boolean; canTop: boolean }>) => {
  let now = await viewScroll(nested);
  for (let t0 = Date.now(); Date.now() - t0 < 4000; await Bun.sleep(50)) {
    now = await viewScroll(nested);
    if (now && Object.entries(want).every(([k, v]) => now![k as "scrolled" | "canTop"] === v)) break;
  }
  return now;
};

describe.skipIf(!hasTmux)("jumping around an agent's terminal inside nvim", () => {
  test("at the live end it can go to the top, and is not scrolled", async () => {
    expect(await viewScroll(nested)).toEqual({ scrolled: false, canTop: true });
  });

  test("Top shows the first line; Bottom comes back to the live end", async () => {
    expect(await viewJump(nested, "top")).toBe(true);
    expect(await until({ canTop: false })).toEqual({ scrolled: true, canTop: false });
    expect(await viewJump(nested, "bottom")).toBe(true);
    expect(await until({ scrolled: false })).toEqual({ scrolled: false, canTop: true });
  });

  test("Bottom puts nvim back in terminal mode, so keys typed in the Terminal view reach the agent again", async () => {
    const r = await resolve(nested);
    if ("ok" in r || r.target?.kind !== "nested") throw new Error("expected a nested terminal");
    const mode = () => sh(["nvim", "--server", r.target!.kind === "nested" ? r.target!.socket : "", "--remote-expr", "mode()"]);
    await viewJump(nested, "top");
    await until({ canTop: false });
    expect(mode()).not.toBe("t");
    await viewJump(nested, "bottom");
    await until({ scrolled: false });
    for (let t0 = Date.now(); Date.now() - t0 < 4000 && mode() !== "t"; await Bun.sleep(50));
    expect(mode()).toBe("t");
  });

  test("a pane that does not exist is reported", async () => {
    expect(await viewScroll("%999999")).toBeNull();
    expect(await viewJump("%999999", "top")).toBe(false);
  });
});

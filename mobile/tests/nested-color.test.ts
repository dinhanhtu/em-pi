import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getScreen } from "../screen.ts";

const hasTmux = Bun.which("tmux") !== null;
const root = mkdtempSync(join(tmpdir(), "nested-color-"));
const SESSION = `emtest-color-${process.pid}`;
const sh = (cmd: string[]) => Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" }).stdout.toString().trim();
let whole = "", split = "", float = "", direct = "";

// `omp` is a copy of bash, so tmux and the process tree see an omp; it prints coloured lines and waits.
const SCRIPT = [
  "printf 'old line\\n'",
  "for i in $(seq 0 39); do printf 'row %s\\n' $i; done",
  "printf '\\033[31mRED\\033[0m and \\033[32mGREEN\\033[0m\\n'",
  "exec 3<> <(:); read -u 3",
  "",
].join("\n");

beforeAll(async () => {
  if (!hasTmux) return;
  mkdirSync(join(root, "bin"));
  copyFileSync(Bun.which("bash")!, join(root, "bin", "omp"));
  writeFileSync(join(root, "emit.sh"), SCRIPT);
  const env = `env PATH=${join(root, "bin")}:${process.env.PATH}`;
  const nested = (extra: string) => `${env} nvim -u NONE -i NONE -c 'terminal omp ${join(root, "emit.sh")}' ${extra} -c startinsert`;
  sh(["tmux", "new-session", "-d", "-s", SESSION, "-x", "100", "-y", "30", nested("")]);
  sh(["tmux", "new-window", "-t", SESSION, nested("-c vsplit")]); // the terminal now spans only part of nvim's width
  const floatLua = `lua local b=vim.api.nvim_create_buf(false,true); vim.api.nvim_open_win(b,true,{relative='editor',row=3,col=10,width=40,height=15,border='rounded'}); vim.cmd('terminal omp ${join(root, "emit.sh")}'); vim.cmd('startinsert')`;
  sh(["tmux", "new-window", "-t", SESSION, `${env} nvim -u NONE -i NONE -c "${floatLua}"`]); // the terminal alone in a bordered float
  sh(["tmux", "new-window", "-t", SESSION, `${env} omp ${join(root, "emit.sh")}`]); // omp straight in the pane
  // Ready when every pane has drawn the last line and nvim/omp are the foreground commands.
  const listing = () => sh(["tmux", "list-panes", "-s", "-t", SESSION, "-F", "#{pane_id} #{pane_current_command}"]).split("\n").map((l) => l.split(" "));
  for (let t0 = Date.now(); Date.now() - t0 < 8000; await Bun.sleep(50)) {
    const now = listing();
    const drawn = now.length === 4 && now.every(([id]) => sh(["tmux", "capture-pane", "-p", "-t", id!]).includes("GREEN"));
    if (drawn && now.filter((p) => p[1] === "nvim").length === 3 && now.some((p) => p[1] === "omp")) break;
  }
  const panes = listing();
  [whole, split, float] = panes.filter((p) => p[1] === "nvim").map((p) => p[0]!) as [string, string, string];
  direct = panes.find((p) => p[1] === "omp")?.[0] ?? "";
});
afterAll(() => {
  if (hasTmux) sh(["tmux", "kill-session", "-t", SESSION]);
  rmSync(root, { recursive: true, force: true });
});

const lines = async (pane: string, color: boolean): Promise<string> => {
  const r = await getScreen(pane, 120, color);
  if (!r.ok) throw new Error(`${pane}: ${r.error}`);
  return r.lines;
};

describe.skipIf(!hasTmux)("colour in the pane view", () => {
  test("omp straight in a pane keeps its colours", async () => {
    expect(await lines(direct, true)).toContain("\x1b[31mRED");
    expect(await lines(direct, false)).not.toContain("\x1b");
  });

  test("omp in an nvim terminal that fills the window gets colours, and its older lines stay above them", async () => {
    const text = await lines(whole, true);
    expect(text).toContain("\x1b[31mRED");
    expect(text).toContain("\x1b[32mGREEN");
    expect(text).not.toContain("38;2;224;226;234"); // nvim's own Normal colour is not painted over the dashboard's
    expect(text).toContain("row 5"); // scrolled out of the 28-row window: still there, from the buffer
    expect(text.indexOf("row 5")).toBeLessThan(text.indexOf("RED"));
    expect(text.split("\n").filter((l) => l.includes("row 39")).length).toBe(1); // not repeated where the two sources meet
    expect(await lines(whole, false)).not.toContain("\x1b");
  });

  test("a terminal in a split gets its own columns only, not the other window's", async () => {
    const text = await lines(split, true);
    expect(text).toContain("\x1b[31mRED");
    expect(text.split("\n").filter((l) => l.includes("GREEN")).length).toBe(1); // the vsplit shows the same terminal twice
    expect(text.split("\n").filter((l) => l.includes("RED")).every((l) => l.replace(/\x1b\[[0-9;]*m/g, "").trim() === "RED and GREEN")).toBe(true);
  });

  test("a terminal in a bordered float gets its colours without the border or what is behind it", async () => {
    const text = await lines(float, true);
    expect(text).toContain("\x1b[31mRED");
    expect(text.split("\n").filter((l) => /RED/.test(l)).every((l) => !/[│╭╰]/.test(l))).toBe(true);
  });

  test("a window scrolled away from the end shows other lines than the latest, so the plain text is used", async () => {
    sh(["tmux", "send-keys", "-t", whole, "C-\\", "C-n", "g", "g"]); // terminal normal mode, then to the top
    for (let t0 = Date.now(); Date.now() - t0 < 3000 && !sh(["tmux", "capture-pane", "-p", "-t", whole]).includes("old line"); await Bun.sleep(50));
    const text = await lines(whole, true);
    expect(text).not.toContain("\x1b");
    expect(text).toContain("RED and GREEN");
  });
});

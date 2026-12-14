import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { jobOf, ptyCapture, ptyKey, ptyLiteralLine, ptyPaneCount, ptyPanes, ptyWrite, restartPane, spawnPane, closePane, stopJob } from "../pty.ts";

// A pty pane on the pty backend: a real shell on a real pty, with a headless screen the phone can read.
const ids: string[] = [];
const open = (cwd = "/tmp", argv = ["bash", "--norc", "-i"], name = "bash") => {
  const id = spawnPane(cwd, argv, name);
  if (!id) throw new Error("spawn failed");
  ids.push(id);
  return id;
};
const waitFor = async (done: () => boolean | Promise<boolean>, ms = 3000): Promise<boolean> => {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await Bun.sleep(50)) if (await done()) return true;
  return false;
};

afterEach(async () => {
  for (const id of ids.splice(0)) await closePane(id);
});
afterAll(() => expect(ptyPaneCount()).toBe(0));

describe("a pane in this process", () => {
  test("typing runs the command and the screen shows what it printed", async () => {
    const id = open();
    expect(await waitFor(() => ptyPaneCount() === 1)).toBe(true);
    ptyLiteralLine(id, "echo pty-works; pwd");
    // The typed line is echoed before the command runs, so wait for its output, not its first appearance.
    const printed = async () => ((await ptyCapture(id, 40)) ?? "").split("\n").some((r) => r.trim() === "/tmp");
    expect(await waitFor(printed)).toBe(true);
    const screen = (await ptyCapture(id, 40))!;
    expect(screen).toContain("pty-works");
    expect(screen).not.toContain("pty-works\r"); // rows are text, without the terminal's line endings
  });

  test("the pane reports the command it is running, deepest child first", async () => {
    const id = open();
    ptyLiteralLine(id, "sleep 5");
    expect(await waitFor(async () => (await ptyPanes()).some((p) => p.paneId === id && p.command === "sleep"))).toBe(true);
    const pane = (await ptyPanes()).find((p) => p.paneId === id)!;
    expect(pane.isOmp).toBe(false);
    expect(pane.pid).toBeGreaterThan(1);
    expect(pane.cursor.y).toBeGreaterThanOrEqual(0);
  });

  test("the job to stop is the process the pane runs, and it goes when it is not the pane's own", async () => {
    const id = open();
    ptyLiteralLine(id, "sleep 5");
    expect(await waitFor(async () => (await jobOf(id))?.pid !== undefined && !(await jobOf(id))!.ownsPane)).toBe(true);
    const job = (await jobOf(id))!;
    expect(job.ownsPane).toBe(false);
    expect(await stopJob(job.pid)).toBe(true);
    expect(await waitFor(async () => (await ptyPanes()).find((p) => p.paneId === id)?.command === "bash")).toBe(true);
  });

  test("a key name sends the bytes a terminal sends", async () => {
    const id = open();
    ptyWrite(id, "printf 'a\nb\n'");
    ptyKey(id, "Enter");
    expect(await waitFor(async () => ((await ptyCapture(id, 10)) ?? "").includes("b"))).toBe(true);
    ptyWrite(id, "echo -n x");
    ptyKey(id, "C-u"); // clears the input line
    ptyLiteralLine(id, "echo cleared");
    expect(await waitFor(async () => ((await ptyCapture(id, 10)) ?? "").includes("cleared"))).toBe(true);
    expect((await ptyCapture(id, 20))).not.toContain("xcleared");
  });

  test("closing stops the process and takes the pane with it", async () => {
    const id = open();
    expect(await waitFor(() => ptyPaneCount() === 1)).toBe(true);
    expect(await closePane(id)).toBe(true);
    expect(await waitFor(() => ptyPaneCount() === 0)).toBe(true);
    expect(await ptyCapture(id, 5)).toBeNull();
  });

  test("a restart runs the same command again under the same pane id", async () => {
    const id = open();
    ptyLiteralLine(id, "MARK=kept"); // state in the old shell must not survive
    const before = await ptyCapture(id, 10);
    expect(await restartPane(id)).toBe(true);
    expect(await waitFor(() => ptyPaneCount() === 1)).toBe(true);
    expect((await ptyPanes()).find((p) => p.paneId === id)?.command).toBe("bash");
    expect(await ptyCapture(id, 10)).not.toBe(before);
  });

  test("a pane whose command exits leaves the list, as tmux does with remain-on-exit off", async () => {
    open("/tmp", ["bash", "--norc", "-c", "true"], "true");
    expect(await waitFor(() => ptyPaneCount() === 0)).toBe(true);
  });
});
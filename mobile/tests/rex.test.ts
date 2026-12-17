import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PANE_ID_RE } from "../agents.ts";
import { resetRexCache, rexKey, rexPanes, rexCapture, viewToPanes } from "../rex.ts";

const BLOCK = "block:01a273a7-7cec-7b12-9d97-a1aa3bc39dd9";
const WINDOW = "window:01a273a7-7d08-7300-8d5a-2b8b23f6c4b0";
const view = {
  label: "amber-cove",
  active_window_id: WINDOW,
  windows: [
    {
      window_id: WINDOW,
      label: "Window 23f6c4b0",
      focused_block_id: BLOCK,
      layers: [
        {
          blocks: [
            { block_id: BLOCK, label: "shell", flavor: "com.superlogical.terminal.shell", host_id: "a0592e5c" },
            { block_id: "block:0000-0000-0000-0000000000ff", label: "fs", flavor: "com.superlogical.fs.fs", host_id: "a0592e5c" },
          ],
        },
      ],
    },
  ],
};

describe("rex panes", () => {
  afterEach(() => resetRexCache());

  test("a terminal block becomes a pane with the fields the dashboard reads", () => {
    const procs = new Map([[BLOCK.slice(-6), { foreground: { pid: 418881, name: "fish" }, child: { pid: 418881, cwd: "/home/travis/x" } }]]);
    const panes = viewToPanes(view, "amber-cove", procs);
    expect(panes).toHaveLength(1); // the fs block is not a terminal
    expect(panes[0]).toMatchObject({
      paneId: `rx:${BLOCK.slice(-6)}`,
      pid: 418881,
      session: "amber-cove",
      window: 1,
      index: 0,
      target: `amber-cove:1.0`,
      command: "fish",
      cwd: "/home/travis/x",
      focused: true,
      isOmp: false,
      server: "a0592e5c",
    });
    expect(PANE_ID_RE.test(panes[0]!.paneId)).toBe(true);
  });

  test("a block running omp is an agent pane, unfocused when another block has focus", () => {
    const procs = new Map([[BLOCK.slice(-6), { foreground: { pid: 7, name: "omp" } }]]);
    const off = { ...view, active_window_id: "window:other" };
    const panes = viewToPanes(off, "amber-cove", procs);
    expect(panes[0]).toMatchObject({ command: "omp", isOmp: true, focused: false, cwd: "" });
  });

  test("an agent launched through a wrapper reads as what the person ran, not the script it runs", () => {
    // rex reports the process's own file name; a bun-hosted omp is "cli.js" although the person typed omp.
    const procs = new Map(
      [[BLOCK.slice(-6), { foreground: { pid: 7, name: "cli.js", argv0: "omp", invoked_path: "/home/travis/.bun/bin/omp" } }]],
    );
    const panes = viewToPanes(view, "amber-cove", procs);
    expect(panes[0]).toMatchObject({ command: "omp", isOmp: true });
  });

  test("a login shell keeps its own name", () => {
    const procs = new Map(
      [[BLOCK.slice(-6), { foreground: { pid: 7, name: "fish", argv0: "-fish", invoked_path: "/run/current-system/sw/bin/fish" } }]],
    );
    expect(viewToPanes(view, "amber-cove", procs)[0]).toMatchObject({ command: "fish", isOmp: false });
  });

  test("rexPanes asks the CLI once per session and once per terminal block", async () => {
    const calls: string[][] = [];
    const run = async (args: string[]) => {
      calls.push(args);
      if (args[0] === "ls") return JSON.stringify({ sessions: [{ session_id: "session:x", label: "amber-cove" }] });
      if (args[0] === "api") return JSON.stringify(view);
      if (args.slice(0, 3).join(" ") === "block call process") return JSON.stringify({ foreground: { pid: 9, name: "zsh" }, child: { pid: 9, cwd: "/tmp/p" } });
      return null;
    };
    const dir = mkdtempSync(join(tmpdir(), "rexpath-"));
    const fake = join(dir, "rex");
    writeFileSync(fake, "#!/bin/sh\nexit 0\n");
    chmodSync(fake, 0o755);
    const saved = process.env.PATH;
    process.env.PATH = dir;
    try {
      const panes = await rexPanes(run, 1_000);
      expect(panes).toHaveLength(1);
      expect(panes[0]).toMatchObject({ paneId: `rx:${BLOCK.slice(-6)}`, command: "zsh", cwd: "/tmp/p" });
      expect(calls.map((c) => c[0])).toEqual(["ls", "api", "block"]);
      expect(calls.find((c) => c[0] === "ls")!.join(" ")).toContain("--json"); // api and block calls answer JSON without it
      expect(calls.find((c) => c[0] === "block")!.join(" ")).not.toContain("--json");
    } finally {
      process.env.PATH = saved;
      resetRexCache();
    }
  });

  test("a poll whose rex calls fail keeps the panes the last poll saw, until they go stale", async () => {
    let healthy = true;
    const run = async (args: string[]) => {
      if (!healthy) return null;
      if (args[0] === "ls") return JSON.stringify({ sessions: [{ session_id: "session:x", label: "amber-cove" }] });
      if (args[0] === "api") return JSON.stringify(view);
      return JSON.stringify({ foreground: { pid: 9, invoked_path: "/bin/omp" }, child: { pid: 9, cwd: "/tmp/p" } });
    };
    const dir = mkdtempSync(join(tmpdir(), "rexpath-"));
    const fake = join(dir, "rex");
    writeFileSync(fake, "#!/bin/sh\nexit 0\n");
    chmodSync(fake, 0o755);
    const saved = process.env.PATH;
    process.env.PATH = dir;
    try {
      expect((await rexPanes(run, 1_000))[0]).toMatchObject({ command: "omp", isOmp: true });
      healthy = false;
      expect((await rexPanes(run, 10_000))[0]).toMatchObject({ command: "omp", isOmp: true, cwd: "/tmp/p" });
      expect(await rexPanes(run, 200_000)).toEqual([]); // a server that stays unreachable is not kept forever
    } finally {
      process.env.PATH = saved;
      resetRexCache();
    }
  });

  test("no rex on PATH means no rex calls at all", async () => {
    let calls = 0;
    const saved = process.env.PATH;
    process.env.PATH = mkdtempSync(join(tmpdir(), "rexnone-"));
    try {
      expect(await rexPanes(async () => (calls++, null), 1_000)).toEqual([]);
      expect(calls).toBe(0);
    } finally {
      process.env.PATH = saved;
      resetRexCache();
    }
  });
});

describe("rex keys and capture", () => {
  test("tmux key names map to rex binding names", () => {
    expect(rexKey("Enter")).toBe("enter");
    expect(rexKey("Escape")).toBe("esc");
    expect(rexKey("BSpace")).toBe("backspace");
    expect(rexKey("BTab")).toBe("shift+tab");
    expect(rexKey("DC")).toBe("delete");
    expect(rexKey("PageUp")).toBe("pageup");
    expect(rexKey("Up")).toBe("up");
    expect(rexKey("C-c")).toBe("ctrl+c");
    expect(rexKey("M-x")).toBe("alt+x");
    expect(rexKey("y")).toBe("y");
    expect(rexKey("F5")).toBeNull();
  });

  const screen = (n: number): string => Array.from({ length: n }, (_, i) => `line ${i + 1}`).join("\n") + "\n\n\n";

  test("a capture returns the visible rows, plus the asked-for history above them", async () => {
    const run = async (args: string[]) => {
      if (args[0] === "capture") return screen(40);
      if (args.slice(0, 3).join(" ") === "block call size") return JSON.stringify({ rows: 24, columns: 80 });
      return null;
    };
    const visible = await rexCapture("rx:abc123", 0, false, run);
    expect(visible.trimEnd().split("\n")).toHaveLength(24);
    expect(visible.trimEnd().split("\n")[0]).toBe("line 17");
    const withHistory = await rexCapture("rx:abc123", 10, false, run);
    expect(withHistory.trimEnd().split("\n")[0]).toBe("line 7");
  });

  test("a colour capture keeps the colour and drops the hyperlinks and CRs the reader cannot draw", async () => {
    const formats: string[] = [];
    const run = async (args: string[]) => {
      if (args[0] === "capture") {
        formats.push(args.find((a) => a.startsWith("--format"))!);
        return "\x1b[0m\x1b[38;2;255;85;85mred\x1b[0m \x1b]8;;file:///a\x1b\\a.ts\x1b]8;;\x1b\\\r\n\x1b[0m   \r\n";
      }
      return JSON.stringify({ rows: 24, columns: 80 });
    };
    expect(await rexCapture("rx:abc123", 0, true, run)).toBe("\x1b[0m\x1b[38;2;255;85;85mred\x1b[0m a.ts\n");
    expect(formats).toEqual(["--format=vt"]);
  });

  test("a dead block captures as empty text", async () => {
    expect(await rexCapture("rx:deadbe", 30, false, async () => null)).toBe("");
  });
});

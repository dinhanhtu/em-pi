import { describe, expect, test } from "bun:test";
import type { Entry, Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { blockAt, codeBlocks } from "../tui/code-run.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const entry = (kind: Entry["kind"], text: string, id = text.slice(0, 4)): Entry => ({ id, ts: "", kind, text });

describe("which code blocks a transcript offers", () => {
  const entries = [
    entry("user", "run ```not code``` please", "u1"),
    entry("assistant", "First:\n```sh\nbun install\n```\nthen\n```ts\nconsole.log(1)\n```\n", "a1"),
    entry("tool", "```sh\nls\n```", "t1"),
    entry("assistant", "Now:\n```bash\nbun test\n```\nand an open one\n```sh\nrm -r", "a2"),
  ];

  test("only closed fences of the agent's replies count, newest first, without the fence's closing newline", () => {
    expect(codeBlocks(entries)).toEqual(["bun test", "console.log(1)", "bun install"]);
  });

  test("each step takes the next older block and wraps round to the newest", () => {
    const first = blockAt(entries, 0)!;
    expect(first).toMatchObject({ code: "bun test", n: 1, of: 3, next: 1 });
    expect(blockAt(entries, first.next)!.code).toBe("console.log(1)");
    expect(blockAt(entries, 3)!.code).toBe("bun test");
    expect(blockAt([entry("assistant", "no code")], 0)).toBeNull();
  });
});

describe("r in a transcript", () => {
  const make = (projectOpen = true) => {
    const posts: [string, unknown][] = [];
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      if (path === "/api/projects") return { ok: true, projects: projectOpen ? [{ name: "shop", git: true, open: 0 }, { name: "other", git: false, open: 0 }] : [] };
      if (path.endsWith("/console")) return { ok: true, cwd: "/h/shop", runs: [] };
      return { ok: true };
    }) as typeof api.get;
    api.post = (async (path: string, data?: unknown) => (posts.push([path, data]), { ok: true })) as typeof api.post;
    const app = new App(api, () => ({ w: 90, h: 24 }), () => {});
    app.panes = [{ paneId: "rx:0a1b2c", cwd: "/h/shop", agent: "omp", status: "idle", name: null, pinnedAt: null } as unknown as Pane];
    const back = { k: "pane", id: "rx:0a1b2c", title: "shop", lines: [], from: 0 } as unknown as App["mode"];
    app.mode = { k: "read", id: "s1", title: "shop", back, cursor: null, from: 0, entries: [entry("assistant", "a\n```sh\nmake one\n```\nb\n```sh\nmake two\n```\n")] };
    return { app, posts };
  };
  const screen = (app: App) => renderApp(app).map(plain).join("\n");

  test("the newest block waits in the input line of the pane's project Console, and nothing runs until Enter", async () => {
    const { app, posts } = make();
    app.key("r");
    await Bun.sleep(30);
    expect(app.mode.k).toBe("console");
    expect(screen(app)).toContain("› make two");
    expect(screen(app)).toContain("Code block 1 of 2");
    expect(posts).toEqual([]);
    app.key("enter");
    await Bun.sleep(30);
    expect(posts).toEqual([["/api/projects/shop/console", { command: "make two" }]]);
  });

  test("Esc back to the transcript and r again takes the next older block", async () => {
    const { app } = make();
    app.key("r");
    await Bun.sleep(30);
    app.key("esc");
    app.key("q");
    await Bun.sleep(30);
    expect(app.mode.k).toBe("read");
    app.key("r");
    await Bun.sleep(30);
    expect(screen(app)).toContain("› make one");
  });

  test("with no project known for the pane the draft survives the project picker", async () => {
    const { app } = make();
    app.panes = [];
    app.key("r");
    await Bun.sleep(30);
    expect(screen(app)).toContain("Pick the project");
    app.key("enter");
    await Bun.sleep(30);
    expect(screen(app)).toContain("› make two");
  });

  test("a transcript without a code block says so and stays", async () => {
    const { app } = make();
    (app.mode as { entries: Entry[] }).entries = [entry("assistant", "plain")];
    app.key("r");
    await Bun.sleep(20);
    expect(app.mode.k).toBe("read");
    expect(screen(app)).toContain("No code block");
  });
});

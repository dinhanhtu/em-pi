import { describe, expect, test } from "bun:test";
import type { GateItem, KnownRoutine } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { gateFileAt, gateGitRows, type GateGit } from "../tui/gate-git.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const approve = (over: Partial<GateItem> = {}): GateItem => ({ id: "g1", routine: "ship it", run: "k", step: "push", title: "Commit and push?", body: "Ready.", options: [{ id: "approve", label: "Approve" }, { id: "deny", label: "Deny" }], multi: false, min: 0, max: 1, input: "choice", status: "open", ...over }) as GateItem;
const git = (n: number, changed = n): GateGit => ({ branch: "main", head: "abc", changed, ahead: 1, behind: 0, remote: null, files: Array.from({ length: n }, (_, i) => ({ path: `f${i + 1}.ts`, letter: i ? "?" : "M" })) }) as unknown as GateGit;

describe("a commit-and-push question's project", () => {
  test("the branch line and a numbered row per file, with the files past the digits counted", () => {
    const rows = gateGitRows(git(11, 14), 60).map(plain);
    expect(rows[0]).toBe("Project now: main · 14 changed · ↑1");
    expect(rows.slice(1, 3)).toEqual(["  1 M f1.ts", "  2 ? f2.ts"]);
    expect(rows.at(-1)).toBe("  and 5 more");
    expect(gateGitRows(null, 60)).toEqual([]);
  });

  test("a digit names its file, and nothing else does", () => {
    expect(gateFileAt(git(3), "2")).toBe("f2.ts");
    expect(gateFileAt(git(3), "4")).toBeNull();
    expect(gateFileAt(git(3), "0")).toBeNull();
    expect(gateFileAt(git(3), "x")).toBeNull();
    expect(gateFileAt(null, "1")).toBeNull();
  });
});

describe("answering one on the text client", () => {
  function setup(gate = approve(), known: Partial<KnownRoutine>[] = [{ name: "ship it", project: "/w/shop" }]) {
    const calls: string[] = [];
    const api = new Api("http://x", "t");
    let diff = "@@ -1 +1 @@\n-old\n+new\n";
    api.get = (async (path: string) => {
      calls.push(path);
      if (path.endsWith("/git/diff?path=f1.ts")) return { ok: true, diff, truncated: false };
      if (path.includes("/git")) return { ok: true, git: git(2) };
      return { gates: [gate], runs: [] };
    }) as typeof api.get;
    const app = new App(api, () => ({ w: 80, h: 24 }), () => {});
    app.known = known as KnownRoutine[];
    app.gates = [gate];
    app.tab = "inbox";
    const press = async (...keys: string[]) => {
      for (const k of keys) {
        app.key(k);
        const { promise, resolve } = Promise.withResolvers<void>();
        setImmediate(resolve);
        await promise;
      }
    };
    return { app, calls, press, edit: (d: string) => (diff = d) };
  }
  const screen = (app: App) => plain(renderApp(app).join("\n"));

  test("Enter reads the routine's project, a digit opens that file's change, r reads it again, q returns to the question", async () => {
    const { app, calls, press, edit } = setup();
    await press("enter");
    expect(calls).toEqual(["/api/routines/ship%20it/git"]);
    expect(screen(app)).toContain("Project now: main · 2 changed · ↑1");
    expect(screen(app)).toContain("1-9 a file's change");
    await press("1");
    expect(calls.at(-1)).toBe("/api/routines/ship%20it/git/diff?path=f1.ts");
    expect(screen(app)).toContain("f1.ts · changes");
    expect(screen(app)).toContain("+new");
    edit("@@ -1 +1 @@\n-old\n+newer\n");
    await press("r");
    expect(calls.at(-1)).toBe("/api/routines/ship%20it/git/diff?path=f1.ts");
    expect(screen(app)).toContain("+newer");
    await press("q");
    expect(app.mode.k).toBe("gate");
    expect(screen(app)).toContain("Project now");
  });

  test("a question that is no approval, or a routine with no project, reads nothing and a digit does nothing", async () => {
    const choice = setup(approve({ options: [{ id: "a", label: "A" }, { id: "b", label: "B" }] }));
    await choice.press("enter", "1");
    expect(choice.calls).toEqual([]);
    expect(choice.app.mode.k).toBe("gate");
    const bare = setup(approve(), [{ name: "ship it", project: null, cwd: null }]);
    await bare.press("enter", "1");
    expect(bare.calls).toEqual([]);
    expect(screen(bare.app)).not.toContain("Project now");
  });
});

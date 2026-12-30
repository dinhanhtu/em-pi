import { describe, expect, test } from "bun:test";
import type { GitRepo, Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { finishSubject, subjectPath } from "../tui/git-subject.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = { paneId: "rx:a1b2c3", agent: "omp", name: "api work", cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane;
const repo = { root: "/p/src", name: "src", branch: "main", head: "abc1234", upstream: null, ahead: 0, behind: 0, files: [{ path: "a.ts", index: "M", worktree: "." }], remotes: [] } as GitRepo;

describe("finishing a commit message from earlier subjects", () => {
  test("the route asks for one subject that continues the line, the pane id and line escaped", () => {
    expect(subjectPath("rx:a1b2c3", "fix: a&b")).toBe("/api/panes/rx%3Aa1b2c3/git/subjects?prefix=fix%3A%20a%26b&limit=1");
  });

  test("a hit replaces the line; no hit keeps it and says why", () => {
    expect(finishSubject("fix", { subjects: ["fix: the thing"] })).toEqual({ text: "fix: the thing" });
    expect(finishSubject("zz", { subjects: [] })).toMatchObject({ text: "zz", note: expect.stringContaining("No earlier commit subject") });
  });
});

describe("Tab in the commit message on a rex pane's Git screen", () => {
  function setup(answer: (prefix: string) => string[]) {
    const asked: string[] = [];
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      if (path === "/api/panes") return [pane];
      if (path.includes("/screen")) return { lines: "raw screen line" };
      if (path.includes("/git/subjects")) {
        asked.push(path);
        return { ok: true, subjects: answer(new URL(path, "http://x").searchParams.get("prefix")!) };
      }
      if (path.endsWith("/git")) return { repo };
      return { gates: [], runs: [] };
    }) as typeof api.get;
    const app = new App(api, () => ({ w: 80, h: 24 }), () => {});
    const press = async (...keys: string[]) => {
      for (const k of keys) {
        app.key(k);
        const { promise, resolve } = Promise.withResolvers<void>();
        setImmediate(resolve);
        await promise;
      }
    };
    return { app, asked, press };
  }
  const screen = (app: App) => plain(renderApp(app).join("\n"));

  test("Tab fills in the subject the server names, and Enter commits that text", async () => {
    const { app, asked, press } = setup((p) => (p === "fi" ? ["fix: the thing"] : []));
    await app.poll();
    await press("enter", "b", "c", "f", "i", "tab");
    expect(asked).toEqual(["/api/panes/rx%3Aa1b2c3/git/subjects?prefix=fi&limit=1"]);
    expect(screen(app)).toContain("commit message: fix: the thing");
    expect(screen(app)).toContain("Tab finish from earlier subjects");
  });

  test("with no continuing subject the line stays and the screen says so", async () => {
    const { app, press } = setup(() => []);
    await app.poll();
    await press("enter", "b", "c", "z", "tab");
    expect(screen(app)).toContain("commit message: z");
    expect(screen(app)).toContain("No earlier commit subject continues this line.");
  });
});

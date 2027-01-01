import { describe, expect, test } from "bun:test";
import type { Project, ProjectDetail } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { detailKey, detailLines, detailPicks, type DetailState } from "../tui/project-detail.ts";
import { projectsKey, startProjects } from "../tui/projects.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const proj = (name: string, open = 0): Project => ({ name, git: true, open }) as Project;
const NOW = 1_700_000_000_000;
const detail: ProjectDetail = {
  git: { branch: "main", head: "abc", changed: 2, ahead: 1, behind: 0, subject: "fix the thing", at: NOW - 3 * 3600_000 },
  panes: [{ paneId: "rx:4", name: "em-pi", agent: "omp", status: "working" }],
  sessions: [{ id: "s-1", agent: "claude", title: "Earlier work", updated: NOW - 86_400_000 }],
};
const state: DetailState = { ...detail, name: "em-pi" };

describe("a project's detail in Open a project", () => {
  test("→ asks for the chosen project's detail, and nothing when no folder matches", () => {
    const s = startProjects([proj("em-pi"), proj("notes")]);
    expect(projectsKey(s, "right")).toBe("detail");
    s.query = "zzz";
    expect(projectsKey(s, "right")).toBeNull();
  });

  test("the panes come first, then the sessions, numbered in one run that digits pick from", () => {
    const lines = detailLines(state, NOW, 80).map(plain);
    expect(lines).toContain("  1 em-pi  omp · working");
    expect(lines).toContain("  2 Earlier work  claude · 1d ago");
    expect(lines.join("\n")).toContain("main · 2 changed · ↑1");
    expect(detailKey(state, "2")).toEqual({ session: detail.sessions[0]! });
    expect(detailKey(state, "1")).toEqual({ pane: detail.panes[0]! });
    expect(detailKey(state, "3")).toBeNull();
    expect(detailKey(state, "enter")).toBe("open");
    expect(detailKey(state, "left")).toBe("back");
    const many: DetailState = { ...state, sessions: Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, agent: "omp" as const, title: `t${i}`, updated: NOW })) };
    expect(detailPicks(many)).toHaveLength(9);
  });

  test("a folder with no git, no pane and no session says so", () => {
    const text = detailLines({ name: "notes", git: null, panes: [], sessions: [] }, NOW, 80).map(plain).join("\n");
    expect(text).toContain("Not a git repository.");
    expect(text).toContain("None open.");
    expect(text).toContain("None yet.");
  });

  test("→ shows the detail, 1 opens the rex pane already there instead of a second window, Enter still starts a new one", async () => {
    const calls: string[] = [];
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      calls.push(path);
      if (path.startsWith("/api/projects/detail")) return { ok: true, ...detail, git: { ...detail.git!, at: Date.now() } };
      if (path.startsWith("/api/projects")) return { projects: [proj("em-pi", 1)] };
      if (path.startsWith("/api/sessions/")) return { entries: [], cursor: null };
      return path.includes("/screen") ? { lines: "hello" } : path === "/api/panes" ? [] : { gates: [], runs: [] };
    }) as typeof api.get;
    api.post = (async (path: string) => (calls.push(`POST ${path}`), { paneId: "rx:9" })) as typeof api.post;
    const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
    // The key handlers resolve on stubbed fetches alone, so one macrotask flush waits for each key's work.
    const press = async (...keys: string[]) => {
      for (const k of keys) {
        app.key(k);
        const { promise, resolve } = Promise.withResolvers<void>();
        setImmediate(resolve);
        await promise;
      }
    };
    await press("o", "right");
    expect(calls).toContain("/api/projects/detail?name=em-pi");
    expect(renderApp(app).map(plain).join("\n")).toContain("1 em-pi  omp · working");
    await press("esc");
    expect(renderApp(app).map(plain).join("\n")).toContain("em-pi  git · 1 pane open");
    await press("right", "2");
    expect(app.mode).toMatchObject({ k: "read", id: "s-1", title: "Earlier work" });
    await press("esc");
    expect(app.mode).toMatchObject({ k: "projects", detail: { name: "em-pi" } });
    await press("enter");
    expect(calls).toContain("POST /api/projects/open");
    expect(app.mode).toMatchObject({ k: "pane", id: "rx:9" });
    app.mode = { k: "list" };
    await press("o", "right", "1");
    expect(app.mode).toMatchObject({ k: "pane", id: "rx:4", title: "em-pi" });
    expect(calls.filter((c) => c === "POST /api/projects/open")).toHaveLength(1);
  });
});

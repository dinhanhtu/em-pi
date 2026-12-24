import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatIssueNote, handleProjects, type NoteDeps } from "../project-routes.ts";
import { isProjectName, listProjects, openProject, openTargetOf, projectPathIn } from "../projects.ts";
import { hideRex } from "./no-rex.ts";
import type { PaneInfo } from "../tmux.ts";

const hasTmux = Bun.which("tmux") !== null;
const root = mkdtempSync(join(tmpdir(), "projects-"));
const SESSION = `emtest-proj-${process.pid}`;
const sh = (cmd: string[]) => Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" }).stdout.toString().trim();
const pane = (cwd: string): PaneInfo => ({ paneId: "%1", pid: 1, session: "0", window: 0, windowName: "", index: 0, target: "0:0.0", command: "bash", cwd, focused: false, isOmp: false, server: "1", cursor: { x: 0, y: 0 } });

let restorePath = (): void => {};
beforeAll(() => {
  restorePath = hideRex();
  for (const d of ["zeta", "Alpha", "beta/.git", ".hidden", "node_modules", "Suite/repo-a/.git", "Suite/plain", "Suite/.hid/.git", "Suite/deep/x/.git"]) mkdirSync(join(root, d), { recursive: true });
  writeFileSync(join(root, "notes.xlsx"), "x"); // a file next to the folders
  mkdirSync(join(root, "real-target"));
  symlinkSync(join(root, "real-target"), join(root, "linked")); // a link to a folder is a project too
  if (hasTmux) sh(["tmux", "new-session", "-d", "-s", SESSION, "-x", "80", "-y", "20", "-c", tmpdir(), "bash --norc -i"]);
});
afterAll(() => {
  restorePath();
  if (hasTmux) sh(["tmux", "kill-session", "-t", SESSION]);
  rmSync(root, { recursive: true, force: true });
});

describe("the project folders", () => {
  test("only visible folders, sorted ignoring case, with whether each is a git repo", () => {
    const names = listProjects(root, []).map((p) => p.name);
    expect(names).toEqual(["Alpha", "beta", "linked", "node_modules", "real-target", "Suite", "Suite/repo-a", "zeta"]);
    expect(listProjects(root, []).find((p) => p.name === "beta")?.git).toBe(true);
    expect(listProjects(root, []).find((p) => p.name === "zeta")?.git).toBe(false);
  });

  test("a repo one level inside a folder is listed as folder/repo; plain, hidden and deeper folders are not", () => {
    const names = listProjects(root, []).map((p) => p.name);
    expect(names).toContain("Suite/repo-a");
    expect(listProjects(root, []).find((p) => p.name === "Suite/repo-a")?.git).toBe(true);
    for (const no of ["Suite/plain", "Suite/.hid", "Suite/deep", "Suite/deep/x"]) expect(names).not.toContain(no);
  });

  test("a pane in a sub-repo counts for it and for its parent folder", () => {
    const open = Object.fromEntries(listProjects(root, [pane(join(root, "Suite/repo-a/src"))]).map((p) => [p.name, p.open]));
    expect(open["Suite/repo-a"]).toBe(1);
    expect(open.Suite).toBe(1);
  });

  test("a pane working in a project or below it counts as open there, a sibling with the same prefix does not", () => {
    const panes = [pane(join(root, "beta")), pane(join(root, "beta/src/deep")), pane(join(root, "beta-two")), pane("/elsewhere")];
    const open = Object.fromEntries(listProjects(root, panes).map((p) => [p.name, p.open]));
    expect(open.beta).toBe(2);
    expect(open.Alpha).toBe(0);
  });

  test("a missing root lists nothing", () => {
    expect(listProjects(join(root, "nope"), [])).toEqual([]);
  });

  test("a name is one visible folder name and nothing like a path", () => {
    for (const bad of ["", ".", "..", ".hidden", "a/b", "../x", "a\\b", "x\0y", 5, null, undefined]) expect(isProjectName(bad)).toBe(false);
    for (const good of ["beta", "My Project", "SIT-Job-Career-M-Portal", "a.b"]) expect(isProjectName(good)).toBe(true);
  });

  // The Console page's Terminal button opens a shell in this name; a null made it guess the last folder, which 404s.
  test("a cwd inside a project names it, however deep; outside one names nothing", () => {
    expect(projectPathIn(root, join(root, "zeta"))).toBe("zeta");
    expect(projectPathIn(root, join(root, "zeta", "src/deep"))).toBe("zeta");
    expect(projectPathIn(root, join(root, "zeta/.worktrees/feat/android"))).toBe("zeta");
    expect(projectPathIn(root, join(root, "Suite/repo-a/.git/hooks"))).toBe("Suite/repo-a");
    expect(projectPathIn(root, join(root, "Suite/plain/x"))).toBe("Suite");
    expect(projectPathIn(root, join(root, "Suite/deep/x"))).toBe("Suite");
    expect(projectPathIn(root, join(root, ".hidden/x"))).toBeNull();
    expect(projectPathIn(root, join(root, "node_modules/x"))).toBe("node_modules/x"); // a shape-valid pair passes as it always did
    expect(projectPathIn(root, root)).toBeNull();
    expect(projectPathIn(root, "/elsewhere")).toBeNull();
  });
});

describe.skipIf(!hasTmux)("opening a project in a new tmux window", () => {
  const windows = () => sh(["tmux", "list-windows", "-t", SESSION, "-F", "#{window_name}"]).split("\n");

  test("it starts a window in the folder without taking the selection", async () => {
    const before = sh(["tmux", "display-message", "-p", "-t", SESSION, "#{window_index}"]);
    const opened = await openProject(root, "beta", SESSION);
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    expect(windows()).toContain("beta");
    for (let t0 = Date.now(); Date.now() - t0 < 3000 && !sh(["tmux", "display-message", "-p", "-t", opened.paneId, "#{pane_current_path}"]).endsWith("/beta"); ) await Bun.sleep(50);
    expect(sh(["tmux", "display-message", "-p", "-t", opened.paneId, "#{pane_current_path}"])).toBe(join(root, "beta"));
    expect(sh(["tmux", "display-message", "-p", "-t", SESSION, "#{window_index}"])).toBe(before);
  });

  test("a live rex server wins over the fallback backend; otherwise the fallback is used", () => {
    expect(openTargetOf(true, "tmux")).toBe("rex");
    expect(openTargetOf(true, "pty")).toBe("rex");
    expect(openTargetOf(false, "tmux")).toBe("tmux");
    expect(openTargetOf(false, "pty")).toBe("pty");
  });

  test("a bad or missing name opens nothing", async () => {
    const count = windows().length;
    for (const bad of ["Suite/../etc", "Suite/repo-a/src", "/Suite", "Suite/"]) expect(await openProject(root, bad, SESSION)).toMatchObject({ ok: false, status: 400 });
    expect(await openProject(root, "Suite/nope", SESSION)).toMatchObject({ ok: false, status: 404 });
    expect(await openProject(root, "../etc", SESSION)).toMatchObject({ ok: false, status: 400 });
    expect(await openProject(root, ".hidden", SESSION)).toMatchObject({ ok: false, status: 400 });
    expect(await openProject(root, "notes.xlsx", SESSION)).toMatchObject({ ok: false, status: 404 }); // a file
    expect(await openProject(root, "missing", SESSION)).toMatchObject({ ok: false, status: 404 });
    expect(windows().length).toBe(count);
  });
});

describe("the project routes", () => {
  const call = (method: string, path: string, headers: Record<string, string> = {}, body?: unknown) => {
    const u = new URL(`http://dash.test${path}`);
    return handleProjects(new Request(u.href, { method, headers: { ...headers, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }), u, "tok").then((r) => r!);
  };
  const auth = { authorization: "Bearer tok" };

  test("the list needs a sign-in", async () => {
    process.env.EM_PI_PROJECTS_DIR = root;
    try {
      expect((await call("GET", "/api/projects")).status).toBe(401);
      const list = (await (await call("GET", "/api/projects", auth)).json()) as { projects: { name: string }[]; opens: string };
      expect(list.projects.map((p) => p.name)).toContain("Alpha");
      // hideRex() is on in this file, so a live host answer is never "rex"; it is the fallback backend.
      expect(["tmux", "pty"]).toContain(list.opens);
    } finally {
      delete process.env.EM_PI_PROJECTS_DIR;
    }
  });

  test("opening needs a token, and a name that is not a project is refused before tmux is touched", async () => {
    process.env.EM_PI_PROJECTS_DIR = root;
    try {
      expect((await call("POST", "/api/projects/open", {}, { name: "beta" })).status).toBe(401);
      const res = await call("POST", "/api/projects/open", auth, { name: "../etc" });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ ok: false, error: "Not a project name." });
      expect((await call("POST", "/api/projects/open", auth, {})).status).toBe(400);
    } finally {
      delete process.env.EM_PI_PROJECTS_DIR;
    }
  });

  test("other paths are not for this module", async () => {
    const u = new URL("http://dash.test/api/panes");
    expect(await handleProjects(new Request(u.href), u, "tok")).toBeNull();
  });
});

describe("opening a project with an agent", () => {
  const typed: [string, string][] = [];
  const deps = {
    open: async (name: unknown) => (name === "ghost" ? ({ ok: false, error: "No such project folder.", status: 404 } as const) : ({ ok: true, paneId: "%77" } as const)),
    type: async (paneId: string, text: string) => void typed.push([paneId, text]),
  };
  const call = async (body: unknown, auth = "Bearer tok") => {
    const u = new URL("http://dash.test/api/projects/open");
    const r = await handleProjects(new Request(u.href, { method: "POST", headers: { authorization: auth, "content-type": "application/json" }, body: JSON.stringify(body) }), u, "tok", deps);
    return { status: r!.status, json: (await r!.json()) as Record<string, unknown> };
  };

  test("each agent is started with the command the pane's own buttons use", async () => {
    typed.length = 0;
    expect(await call({ name: "beta", agent: "omp" })).toEqual({ status: 200, json: { ok: true, paneId: "%77", agent: "omp" } });
    await call({ name: "beta", agent: "claude" });
    await call({ name: "beta", agent: "agy" });
    expect(typed).toEqual([["%77", "omp --approval-mode=yolo"], ["%77", "claude --dangerously-skip-permissions"], ["%77", "agy --dangerously-skip-permissions"]]);
  });

  test("without an agent only the window opens, as before", async () => {
    typed.length = 0;
    expect(await call({ name: "beta" })).toEqual({ status: 200, json: { ok: true, paneId: "%77" } });
    expect(typed).toEqual([]);
  });

  test("an unknown agent is refused before anything is opened or typed, even a shell command", async () => {
    typed.length = 0;
    for (const agent of ["rm -rf /", "OMP", "", null, 5]) expect((await call({ name: "beta", agent })).status).toBe(400);
    expect(typed).toEqual([]);
  });

  test("a project that cannot be opened types nothing", async () => {
    typed.length = 0;
    expect(await call({ name: "ghost", agent: "omp" })).toEqual({ status: 404, json: { ok: false, error: "No such project folder." } });
    expect(typed).toEqual([]);
  });

  test("it is a write: no sign-in, no window", async () => {
    typed.length = 0;
    expect((await call({ name: "beta", agent: "omp" }, "Bearer nope")).status).toBe(401);
    expect(typed).toEqual([]);
  });
});

describe("handing a list of issues to another project's agent", () => {
  const auth = { authorization: "Bearer tok" };
  const call = async (body: unknown, headers: Record<string, string> = auth, note: Partial<NoteDeps> = {}) => {
    const u = new URL("http://dash.test/api/projects/note");
    const deps: NoteDeps = {
      agentPane: async () => null,
      blocker: async () => null,
      send: async () => ({ ok: true as const }),
      open: async () => ({ ok: true as const, paneId: "%9" }),
      type: async () => {},
      ...note,
    };
    const r = await handleProjects(new Request(u.href, { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify(body) }), u, "tok", { open: async () => ({ ok: true as const, paneId: "%9" }), type: async () => {} }, deps);
    return { status: r!.status, json: (await r!.json()) as Record<string, unknown> };
  };

  test("a list becomes one numbered message", () => {
    expect(formatIssueNote("one thing")).toBe("one thing");
    expect(formatIssueNote("- a\r\n* b\n\n  c  ")).toBe("1) a 2) b 3) c");
  });

  test("it needs a sign-in, a real project name and some text", async () => {
    expect((await call({ name: "beta", text: "x" }, {})).status).toBe(401);
    expect((await call({ name: "../etc", text: "x" })).status).toBe(400);
    expect((await call({ name: "beta", text: "  " })).status).toBe(400);
  });

  test("a live agent pane gets the numbered list typed into it", async () => {
    const sent: [string, string][] = [];
    const res = await call({ name: "beta", text: "- login 500\n* cart slow\nlast line" }, auth, {
      agentPane: async () => "%5",
      send: async (paneId, text) => (void sent.push([paneId, text]), { ok: true as const }),
    });
    expect(res).toEqual({ status: 200, json: { ok: true, paneId: "%5", sent: true } });
    expect(sent).toEqual([["%5", "1) login 500 2) cart slow 3) last line"]]);
  });

  test("a pane whose agent is asking is opened, not typed into", async () => {
    let typed = 0;
    const res = await call({ name: "beta", text: "issues" }, auth, {
      agentPane: async () => "%5",
      blocker: async () => "The agent there is asking something: open the pane to answer it.",
      send: async () => (void typed++, { ok: true as const }),
    });
    expect(res.json).toMatchObject({ ok: true, paneId: "%5", sent: false });
    expect(typed).toBe(0);
  });

  test("a project with no agent pane gets a fresh one, and the note waits", async () => {
    const typed: [string, string][] = [];
    const res = await call({ name: "beta", text: "issues" }, auth, {
      open: async () => ({ ok: true as const, paneId: "%7" }),
      type: async (paneId, text) => void typed.push([paneId, text]),
    });
    expect(res.json).toMatchObject({ ok: true, paneId: "%7", sent: false });
    expect(typed).toEqual([["%7", "omp --approval-mode=yolo"]]);
  });
});

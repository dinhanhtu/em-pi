import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isTaskId, parseTaskDetail, taskProjects } from "../emtasks.ts";
import { handleTasks } from "../task-routes.ts";

let dir = "";
const saved = { projects: process.env.EM_PI_PROJECTS_DIR, bin: process.env.EM_BIN };

const board = (name: string, bytes: string) => {
  mkdirSync(join(dir, name, ".em-sdd", "data"), { recursive: true });
  writeFileSync(join(dir, name, ".em-sdd", "data", "lifecycle.db"), bytes);
};

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "tasks-"));
  board("zeta", "x");
  board("em", "x");
  board("alpha", "x");
  board("broken", "x");
  board("empty", ""); // a zero-byte board is not a board
  board(".hidden", "x");
  mkdirSync(join(dir, "plain")); // no board at all
  // A stand-in for `em`: prints one task named after the folder it was pointed at; the "broken" project fails.
  const bin = join(dir, "fake-em");
  writeFileSync(bin, `#!/bin/sh\n[ "$1" = update-task ] && { echo "$@" >> ${dir}/calls; exit 0; }\n[ "$1" = task ] && { echo 'INFO log line'; echo '{"task_id":"'$2'","feature_slug":"f","phase":"Setup","file_path":"src/a.ts","status":"todo","notes":"first note","time_spent_mins":8.0,"human_time_mins":60.0,"total_tokens":10000,"tokens_estimated":1,"implementer_type":"claude","implementer_model":"sonnet","lane":null,"updated_at":"2026-10-23T08:18:55Z"}'; exit 0; }\nwhile [ $# -gt 0 ]; do [ "$1" = "--root" ] && root="$2"; shift; done\nname=\${root##*/}\n[ "$name" = broken ] && { echo "boom" >&2; exit 1; }\necho 'INFO log line'\necho "[{\\"task_id\\":\\"$name-1\\",\\"feature_slug\\":\\"f\\",\\"description\\":\\"d\\",\\"status\\":\\"todo\\",\\"phase\\":null}]"\n`);
  chmodSync(bin, 0o755);
  process.env.EM_PI_PROJECTS_DIR = dir;
  process.env.EM_BIN = bin;
});

afterAll(() => {
  for (const [k, v] of [["EM_PI_PROJECTS_DIR", saved.projects], ["EM_BIN", saved.bin]] as const) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(dir, { recursive: true, force: true });
});

const get = async (query: string, authed = true) => {
  const res = await handleTasks(new Request(`http://x/api/em/tasks${query}`, { headers: authed ? { authorization: "Bearer t" } : {} }), new URL(`http://x/api/em/tasks${query}`), "t");
  return res && { status: res.status, body: (await res.json()) as Record<string, unknown> };
};

describe("task projects", () => {
  test("only folders with a task board, em first, then by name", () => {
    expect(taskProjects(dir)).toEqual(["em", "alpha", "broken", "zeta"]);
  });

  test("one project's tasks; a name that is not listed falls back to the first instead of reaching a path", async () => {
    const one = await get("?project=zeta");
    expect(one?.body).toMatchObject({ project: "zeta", tasks: [{ task_id: "zeta-1" }] });
    for (const bad of ["../..", "plain", "%2e%2e", ".hidden", ""]) expect((await get(`?project=${bad}`))?.body).toMatchObject({ project: "em", tasks: [{ task_id: "em-1" }] });
    expect((await get(""))?.body).toMatchObject({ project: "em" });
  });

  test("all projects are tagged, and one that cannot be read is named rather than failing the rest", async () => {
    const all = await get("?project=all");
    expect(all?.body).toMatchObject({ project: "all", projects: ["em", "alpha", "broken", "zeta"], failed: ["broken"] });
    expect((all?.body.tasks as { task_id: string; project: string }[]).map((t) => [t.project, t.task_id])).toEqual([["em", "em-1"], ["alpha", "alpha-1"], ["zeta", "zeta-1"]]);
  });

  test("a project that cannot be read is an error on its own; auth and path are checked", async () => {
    expect((await get("?project=broken"))?.status).toBe(502);
    expect((await get("?project=em&status=bogus"))?.status).toBe(502);
    expect((await get("", false))?.status).toBe(401);
    expect(await handleTasks(new Request("http://x/api/other"), new URL("http://x/api/other"), "t")).toBeNull();
  });
});

const post = async (body: unknown, token = "t") => {
  const res = await handleTasks(new Request("http://x/api/em/tasks/status", { method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body) }), new URL("http://x/api/em/tasks/status"), "t");
  return res!.status;
};

describe("setting a task's status", () => {
  test("only a listed project, a task id and a known status reach em, with the id never read as an option", async () => {
    expect(await post({ project: "zeta", id: "ZET-1", status: "done" })).toBe(200);
    expect(readFileSync(join(dir, "calls"), "utf8").trim()).toBe(`update-task ZET-1 --status done --root ${join(dir, "zeta")}`);
    for (const bad of [{ project: "plain", id: "A-1", status: "done" }, { project: "../x", id: "A-1", status: "done" }, { project: "zeta", id: "--root", status: "done" }, { project: "zeta", id: "A 1", status: "done" }, { project: "zeta", id: "A-1", status: "all" }, { project: "zeta", id: "A-1" }]) expect(await post(bad)).toBe(400);
    expect(readFileSync(join(dir, "calls"), "utf8").trim().split("\n").length).toBe(1);
  });
  test("a wrong token is refused and ids are checked", async () => {
    expect(await post({ project: "zeta", id: "A-1", status: "done" }, "wrong")).toBe(401);
    expect([isTaskId("045-my-feature-TASK001"), isTaskId("A.b_c-1"), isTaskId("-x"), isTaskId(""), isTaskId("a/b"), isTaskId(5)]).toEqual([true, true, false, false, false, false]);
  });
});

const call = async (path: string, init: RequestInit & { token?: string } = {}) => {
  const res = await handleTasks(new Request(`http://x${path}`, { ...init, headers: { authorization: `Bearer ${init.token ?? "t"}` } }), new URL(`http://x${path}`), "t");
  return { status: res!.status, body: (await res!.json()) as Record<string, unknown> };
};

describe("task detail and notes", () => {
  test("detail reads one task and keeps an id from being read as an option", async () => {
    const ok = await call("/api/em/tasks/detail?project=zeta&id=ZET-1");
    expect(ok.body.task).toMatchObject({ task_id: "ZET-1", notes: "first note", implementer: "claude · sonnet", tokens_estimated: true, time_spent_mins: 8 });
    for (const bad of ["project=plain&id=A-1", "project=zeta&id=--root", "project=zeta", "project=../x&id=A-1"]) expect((await call(`/api/em/tasks/detail?${bad}`)).status).toBe(400);
    expect((await call("/api/em/tasks/detail?project=zeta&id=A-1", { token: "wrong" })).status).toBe(401);
  });

  test("a note is appended through em with `=` so a leading dash is text, and bad input never reaches em", async () => {
    const note = (body: unknown, token = "t") => call("/api/em/tasks/note", { method: "POST", body: JSON.stringify(body), token });
    const before = readFileSync(join(dir, "calls"), "utf8").trim().split("\n").length;
    expect((await note({ project: "zeta", id: "ZET-1", note: "  --root /etc  " })).status).toBe(200);
    expect(readFileSync(join(dir, "calls"), "utf8").trim().split("\n").pop()).toBe(`update-task ZET-1 --notes=--root /etc --root ${join(dir, "zeta")}`);
    for (const bad of [{ project: "zeta", id: "ZET-1", note: "   " }, { project: "zeta", id: "ZET-1", note: "x".repeat(2001) }, { project: "plain", id: "ZET-1", note: "a" }, { project: "zeta", id: "-x", note: "a" }, { project: "zeta", id: "ZET-1" }]) expect((await note(bad)).status).toBe(400);
    expect((await note({ project: "zeta", id: "ZET-1", note: "a" }, "wrong")).status).toBe(401);
    expect(readFileSync(join(dir, "calls"), "utf8").trim().split("\n").length).toBe(before + 1);
  });

  test("blank and missing fields come back as null, and a reply with no object is an error", () => {
    expect(parseTaskDetail('INFO x\n{"task_id":"A","status":"done","notes":"","assigned_to":"bob","time_spent_mins":null}')).toMatchObject({ notes: null, implementer: "bob", time_spent_mins: null, tokens_estimated: false });
    expect(() => parseTaskDetail("INFO only logs")).toThrow();
  });
});

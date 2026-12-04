import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { taskProjects } from "../emtasks.ts";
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
  writeFileSync(bin, `#!/bin/sh\nwhile [ $# -gt 0 ]; do [ "$1" = "--root" ] && root="$2"; shift; done\nname=\${root##*/}\n[ "$name" = broken ] && { echo "boom" >&2; exit 1; }\necho 'INFO log line'\necho "[{\\"task_id\\":\\"$name-1\\",\\"feature_slug\\":\\"f\\",\\"description\\":\\"d\\",\\"status\\":\\"todo\\",\\"phase\\":null}]"\n`);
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

import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleConsole } from "../console-routes.ts";
import { parseHash } from "../web/src/hash.ts";

// The global Console runs in a project folder with no pane open, so the folder comes from the name alone.
let root = "";
let before: string | undefined;
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "empi-gconsole-"));
  mkdirSync(join(root, "alpha"));
  before = process.env.EM_PI_PROJECTS_DIR;
  process.env.EM_PI_PROJECTS_DIR = root;
});
afterAll(() => {
  if (before === undefined) delete process.env.EM_PI_PROJECTS_DIR;
  else process.env.EM_PI_PROJECTS_DIR = before;
  rmSync(root, { recursive: true, force: true });
});

const call = (method: string, path: string, body?: unknown) => {
  const req = new Request(`http://x${path}`, { method, headers: { authorization: "Bearer t", "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  return handleConsole(req, new URL(req.url), "t");
};

test("a command runs in the named project folder and its run is listed there", async () => {
  const started = (await (await call("POST", "/api/projects/alpha/console", { command: "pwd" }))!.json()) as { run: { id: string } };
  await Bun.sleep(300);
  const list = (await (await call("GET", "/api/projects/alpha/console"))!.json()) as { cwd: string; project: string; runs: { id: string; output: string }[] };
  expect(list.cwd).toBe(join(root, "alpha"));
  expect(list.project).toBe("alpha");
  expect(list.runs.find((r) => r.id === started.run.id)?.output).toContain(join(root, "alpha"));
});

test("a name that leaves the projects folder or does not exist is refused", async () => {
  expect((await call("GET", "/api/projects/..%2Fetc/console"))!.status).toBe(400);
  expect((await call("GET", "/api/projects/.hidden/console"))!.status).toBe(400);
  expect((await call("GET", "/api/projects/nope/console"))!.status).toBe(404);
  expect((await call("POST", "/api/projects/nope/console", { command: "id" }))!.status).toBe(404);
});

test("#/console with no pane is the global Console and with a pane stays that pane's", () => {
  expect(parseHash("#/console")).toEqual({ name: "globalConsole" });
  expect(parseHash("#/console/%2512")).toEqual({ name: "console", id: "%12" });
});

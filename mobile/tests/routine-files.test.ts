import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { forgetKnownRoutines } from "../routine-known.ts";
import { handleRoutines } from "../routine-routes.ts";

const tmp = mkdtempSync(join(tmpdir(), "em-routine-files-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));
const oldBin = process.env.EM_ROUTINE_BIN, oldDir = process.env.EM_ROUTINES_DIR;
afterAll(() => {
  if (oldBin === undefined) delete process.env.EM_ROUTINE_BIN; else process.env.EM_ROUTINE_BIN = oldBin;
  if (oldDir === undefined) delete process.env.EM_ROUTINES_DIR; else process.env.EM_ROUTINES_DIR = oldDir;
});

const dir = join(tmp, "routines");
const daily = join(dir, "daily.yml"), broken = join(dir, "broken.yml");
let n = 0;

// A fake `em`: lists two files, `validate` accepts any text without BAD and prints its name, `example` prints a stub.
beforeEach(() => {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(daily, "name: daily\nsteps: [a]\n");
  writeFileSync(broken, "BAD\n");
  const list = JSON.stringify({ routines: [{ name: "daily", file: daily, steps: 1 }], errors: [{ file: broken, error: "step 1: nope" }] });
  const bin = join(tmp, `em${n++}`);
  writeFileSync(bin, `#!/bin/sh
case "$2" in
  list) cat <<'EOF'
${list}
EOF
  ;;
  validate) if grep -q BAD "$3"; then echo "$3: step 1: nope" >&2; exit 1; fi; echo "ok: $(sed -n 's/^name: //p' "$3") (1 steps)";;
  example) printf '# an example\\nname: %s\\nsteps: []\\n' "$3";;
  projects) case "$3" in
    add) if [ -d "$4" ]; then echo "added: $4"; else echo "$4 is not a folder" >&2; exit 1; fi;;
    remove) if [ "$4" = "/code/listed" ]; then echo "removed: $4"; else exit 1; fi;;
  esac;;
esac
`);
  chmodSync(bin, 0o755);
  process.env.EM_ROUTINE_BIN = bin;
  process.env.EM_ROUTINES_DIR = dir;
  forgetKnownRoutines();
});

const call = (method: string, path: string, body?: unknown, auth = "Bearer tok") =>
  handleRoutines(new Request(`http://x${path}`, { method, headers: { authorization: auth, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }), new URL(`http://x${path}`), "tok").then((r) => r!);
const json = async (r: Response) => (await r.json()) as { ok: boolean; error?: string; yaml?: string; file?: string };

describe("reading a routine file", () => {
  test("only a file `em` listed can be read, and it needs the write token", async () => {
    const ok = await json(await call("GET", `/api/routine-file?file=${encodeURIComponent(daily)}`));
    expect(ok).toEqual({ ok: true, yaml: "name: daily\nsteps: [a]\n" });
    expect((await call("GET", `/api/routine-file?file=${encodeURIComponent(broken)}`)).status).toBe(200);
    for (const file of ["/etc/passwd", join(dir, "other.yml"), `${dir}/../routines/daily.yml`, ""]) expect((await call("GET", `/api/routine-file?file=${encodeURIComponent(file)}`)).status).toBe(404);
    expect((await call("GET", `/api/routine-file?file=${encodeURIComponent(daily)}`, undefined, "Bearer nope")).status).toBe(401);
  });
});

describe("saving a routine file", () => {
  const save = (file: string, yaml: string) => call("PUT", "/api/routine-file", { file, yaml });

  test("em reads the text first: a good one replaces the file and keeps the old text as .prev, a bad one changes nothing", async () => {
    const bad = await save(daily, "name: daily\nBAD\n");
    expect(bad.status).toBe(422);
    expect((await json(bad)).error).toContain("step 1: nope");
    expect(readFileSync(daily, "utf8")).toBe("name: daily\nsteps: [a]\n");
    expect((await save(daily, "name: daily\nsteps: [a, b]\n")).status).toBe(200);
    expect(readFileSync(daily, "utf8")).toBe("name: daily\nsteps: [a, b]\n");
    expect(readFileSync(`${daily}.prev`, "utf8")).toBe("name: daily\nsteps: [a]\n");
    expect(existsSync(`${daily}.${process.pid}.tmp`)).toBe(false);
  });

  test("a routine keeps its name; a file em could not load may become any valid routine", async () => {
    const rename = await save(daily, "name: other\nsteps: [a]\n");
    expect(rename.status).toBe(422);
    expect((await json(rename)).error).toBe("The name has to stay daily.");
    expect((await save(broken, "name: fixed\nsteps: [a]\n")).status).toBe(200);
  });

  test("a path em did not list, a huge text and a missing field are refused; the write token is needed", async () => {
    expect((await save("/tmp/evil.yml", "name: x\n")).status).toBe(404);
    expect(existsSync("/tmp/evil.yml")).toBe(false);
    expect((await save(daily, `name: daily\n# ${"x".repeat(70_000)}\n`)).status).toBe(413);
    expect((await call("PUT", "/api/routine-file", { file: daily })).status).toBe(400);
    expect((await call("PUT", "/api/routine-file", { file: daily, yaml: "name: daily\n" }, "Bearer nope")).status).toBe(401);
    expect(readFileSync(daily, "utf8")).toBe("name: daily\nsteps: [a]\n");
  });
});

describe("checking a routine text without saving", () => {
  const check = (file: string, yaml: string, auth?: string) => call("POST", "/api/routine-file/check", { file, yaml }, auth);

  test("answers with em's summary or the reason a save would be refused, and never writes", async () => {
    const good = await check(daily, "name: daily\nsteps: [a, b]\n");
    expect(((await good.json()) as { summary: string }).summary).toBe("ok: daily (1 steps)");
    expect((await json(await check(daily, "name: daily\nBAD\n"))).error).toContain("step 1: nope");
    expect((await json(await check(daily, "name: other\nsteps: [a]\n"))).error).toBe("The name has to stay daily.");
    expect(readFileSync(daily, "utf8")).toBe("name: daily\nsteps: [a]\n");
    expect(existsSync(`${daily}.prev`)).toBe(false);
  });

  test("holds an unlisted path and a missing token to the same rules as a save", async () => {
    expect((await check("/tmp/evil.yml", "name: x\n")).status).toBe(404);
    expect((await check(daily, "name: daily\n", "Bearer nope")).status).toBe(401);
  });
});

describe("removing a routine", () => {
  const remove = (file: string, auth?: string) => call("DELETE", `/api/routine-file?file=${encodeURIComponent(file)}`, undefined, auth);

  test("the file and its .prev copy are erased; a file em could not load can go too", async () => {
    writeFileSync(`${daily}.prev`, "older");
    expect((await remove(daily)).status).toBe(200);
    expect(existsSync(daily)).toBe(false);
    expect(existsSync(`${daily}.prev`)).toBe(false);
    expect((await remove(broken)).status).toBe(200);
    expect(existsSync(broken)).toBe(false);
  });

  test("an unlisted path and a missing token change nothing", async () => {
    const other = join(tmp, "other.yml");
    writeFileSync(other, "x");
    expect((await remove(other)).status).toBe(404);
    expect(existsSync(other)).toBe(true);
    expect((await remove(daily, "Bearer nope")).status).toBe(401);
    expect(existsSync(daily)).toBe(true);
  });

  test("a routine with a run in progress is refused until it is stopped", async () => {
    const old = process.env.EM_ROUTINES_STATE;
    process.env.EM_ROUTINES_STATE = join(tmp, "state");
    try {
      mkdirSync(join(tmp, "state", "runs", "daily"), { recursive: true });
      writeFileSync(join(tmp, "state", "runs", "daily", "k.json"), JSON.stringify({ routine: "daily", key: "k", status: "running", manual: true, started: "2026-12-07T09:00:00+08:00", steps: {} }));
      const r = await remove(daily);
      expect(r.status).toBe(409);
      expect(existsSync(daily)).toBe(true);
    } finally {
      if (old === undefined) delete process.env.EM_ROUTINES_STATE; else process.env.EM_ROUTINES_STATE = old;
    }
  });
});

describe("clearing the history of a routine that is gone", () => {
  const state = join(tmp, "state-clear");
  const old = process.env.EM_ROUTINES_STATE;
  const put = (name: string, status: string) => {
    mkdirSync(join(state, "runs", name), { recursive: true });
    writeFileSync(join(state, "runs", name, "k.json"), JSON.stringify({ routine: name, key: "k", status, manual: true, started: "2026-12-07T09:00:00+08:00", steps: {} }));
  };
  const clear = (name: string, auth?: string) => call("DELETE", `/api/routines/${name}/runs`, undefined, auth);
  beforeEach(() => { rmSync(state, { recursive: true, force: true }); process.env.EM_ROUTINES_STATE = state; });
  afterAll(() => { if (old === undefined) delete process.env.EM_ROUTINES_STATE; else process.env.EM_ROUTINES_STATE = old; });

  test("a routine em no longer lists loses its runs; one it lists, or one still running, keeps them", async () => {
    put("ghost", "done"); put("daily", "done"); put("busy", "running");
    expect((await clear("ghost")).status).toBe(200);
    expect(existsSync(join(state, "runs", "ghost"))).toBe(false);
    expect((await clear("daily")).status).toBe(409);
    expect((await clear("busy")).status).toBe(409);
    expect(existsSync(join(state, "runs", "daily"))).toBe(true);
    expect(existsSync(join(state, "runs", "busy"))).toBe(true);
  });

  test("when em cannot list its routines nothing is cleared, and a bad name or missing token is refused", async () => {
    put("ghost", "done");
    process.env.EM_ROUTINE_BIN = join(tmp, "no-such-em");
    forgetKnownRoutines();
    expect((await clear("ghost")).status).toBe(503);
    expect(existsSync(join(state, "runs", "ghost"))).toBe(true);
    expect((await clear("..%2Fghost")).status).toBe(400);
    expect((await clear("ghost", "Bearer nope")).status).toBe(401);
  });
});

describe("a new routine from text", () => {
  const make = (name: unknown, yaml: unknown, auth?: string) => call("POST", "/api/routines/new", { name, yaml }, auth);
  const text = (name: string) => `name: ${name}\nsteps: [a]\n`;

  test("is written under its own name in the routines folder, private, and never over an existing one", async () => {
    const r = await json(await make("nightly", text("nightly")));
    expect(r).toEqual({ ok: true, file: join(dir, "nightly.yml") });
    expect(readFileSync(join(dir, "nightly.yml"), "utf8")).toBe(text("nightly"));
    expect((statSync(join(dir, "nightly.yml")).mode & 0o777).toString(8)).toBe("600");
    expect((await make("daily", text("daily"))).status).toBe(409);
    expect((await make("nightly", text("nightly"))).status).toBe(409);
  });

  test("a name with a path in it, text em refuses or under another name, and missing fields are refused", async () => {
    for (const name of ["../evil", "a/b", "", "x".repeat(65), "with space"]) expect((await make(name, text("ok"))).status).toBe(400);
    expect((await make("ok", "BAD\n")).status).toBe(422);
    expect((await make("ok", text("other"))).status).toBe(422);
    expect((await call("POST", "/api/routines/new", { name: "ok" })).status).toBe(400);
    expect((await make("ok", text("ok"), "Bearer nope")).status).toBe(401);
    expect(existsSync(join(dir, "ok.yml"))).toBe(false);
  });
});

describe("project folders", () => {
  const add = (folder: unknown, auth?: string) => call("POST", "/api/routines/projects", { folder }, auth);

  test("a folder is added through em, a missing or relative one is refused, and the write token is needed", async () => {
    expect(await json(await add(tmp))).toMatchObject({ ok: true, folder: tmp });
    const missing = await add(join(tmp, "nope"));
    expect(missing.status).toBe(422);
    expect((await json(missing)).error).toContain("is not a folder");
    expect((await add("relative/path")).status).toBe(400);
    expect((await add(tmp, "Bearer nope")).status).toBe(401);
  });

  test("a listed folder can be taken off, an unknown one is a 404", async () => {
    const off = (folder: string) => call("DELETE", `/api/routines/projects?folder=${encodeURIComponent(folder)}`);
    expect((await off("/code/listed")).status).toBe(200);
    expect((await off("/code/other")).status).toBe(404);
  });

  test("a new routine for a project is written in its .em/routines, and the project is added first", async () => {
    const proj = join(tmp, "shop");
    mkdirSync(proj, { recursive: true });
    const made = await json(await call("POST", "/api/routines/new", { name: "nightly", yaml: "name: nightly\nsteps: [a]\n", project: proj }));
    expect(made).toEqual({ ok: true, file: join(proj, ".em", "routines", "nightly.yml") });
    expect(readFileSync(made.file!, "utf8")).toBe("name: nightly\nsteps: [a]\n");
    expect(existsSync(join(dir, "nightly.yml"))).toBe(false);
  });

  test("the folder em runs in is reported as always read, and a routine can be made there without adding it to the list", async () => {
    const saved = process.env.PROJECT_ROOT;
    const cur = join(tmp, "current-project");
    process.env.PROJECT_ROOT = cur;
    try {
      const got = (await (await call("GET", "/api/routines/projects")).json()) as { current: string; candidates: string[] };
      expect(got.current).toBe(cur);
      expect(got.candidates).not.toContain(cur);
      // The fake em refuses `projects add` for a folder that does not exist: reaching it would fail with 422.
      const made = await json(await call("POST", "/api/routines/new", { name: "here", yaml: "name: here\nsteps: [a]\n", project: cur }));
      expect(made).toEqual({ ok: true, file: join(cur, ".em", "routines", "here.yml") });
    } finally {
      if (saved === undefined) delete process.env.PROJECT_ROOT;
      else process.env.PROJECT_ROOT = saved;
    }
  });

  test("a project that cannot be added, or text em refuses, leaves no file behind", async () => {
    const r = await call("POST", "/api/routines/new", { name: "x", yaml: "name: x\nsteps: [a]\n", project: join(tmp, "missing-project") });
    expect(r.status).toBe(422);
    expect(existsSync(join(tmp, "missing-project"))).toBe(false);
    const proj = join(tmp, "shop2");
    mkdirSync(proj, { recursive: true });
    expect((await call("POST", "/api/routines/new", { name: "y", yaml: "BAD\n", project: proj })).status).toBe(422);
    expect(existsSync(join(proj, ".em"))).toBe(false);
    expect((await call("POST", "/api/routines/new", { name: "z", yaml: "name: z\nsteps: [a]\n", project: "relative" })).status).toBe(400);
  });
});

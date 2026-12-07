import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { forgetKnownRoutines } from "../routine-known.ts";
import { handleRoutines } from "../routine-routes.ts";

const tmp = mkdtempSync(join(tmpdir(), "em-routine-draft-"));
const saved = { bin: process.env.EM_ROUTINE_BIN, dir: process.env.EM_ROUTINES_DIR, omp: process.env.EM_ROUTINE_OMP_BIN };
const restore = (k: string, v: string | undefined) => (v === undefined ? delete process.env[k] : (process.env[k] = v));
afterAll(() => {
  restore("EM_ROUTINE_BIN", saved.bin);
  restore("EM_ROUTINES_DIR", saved.dir);
  restore("EM_ROUTINE_OMP_BIN", saved.omp);
  rmSync(tmp, { recursive: true, force: true });
});

const dir = join(tmp, "routines");
const promptFile = join(tmp, "prompt.txt");
let n = 0;

/** Fake `em` (as in routine-files.test.ts: validate refuses text with BAD) and a fake omp that answers from `$ANSWER`, or per attempt. */
function fakes(omp: string): void {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const em = join(tmp, `em${n}`), bin = join(tmp, `omp${n++}`);
  writeFileSync(em, `#!/bin/sh
case "$2" in
  list) echo '{"routines":[],"errors":[]}';;
  validate) if grep -q BAD "$3"; then echo "$3: step 1: nope" >&2; exit 1; fi; echo "ok: $(sed -n 's/^name: //p' "$3") (1 steps)";;
  example) printf '# an example\\n# Copy to somewhere\\nname: %s\\nsteps: []\\n' "$3";;
esac
`);
  writeFileSync(bin, `#!/bin/sh\nfor last; do :; done\nprintf %s "$last" > ${promptFile}\nprintf '%s\\n' "$@" > ${promptFile}.args\n${omp}\n`);
  chmodSync(em, 0o755);
  chmodSync(bin, 0o755);
  process.env.EM_ROUTINE_BIN = em;
  process.env.EM_ROUTINES_DIR = dir;
  process.env.EM_ROUTINE_OMP_BIN = bin;
  forgetKnownRoutines();
}

const call = (method: string, path: string, body?: unknown, auth = "Bearer tok") =>
  handleRoutines(new Request(`http://x${path}`, { method, headers: { authorization: auth, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }), new URL(`http://x${path}`), "tok").then((r) => r!);
type State = { ok: boolean; error?: string; id?: string; state?: string; yaml?: string; summary?: string; problem?: string };
const json = async (r: Response) => (await r.json()) as State;

// Polls the job the way the phone does: the work is a real child process, and the server exposes no promise to await.
async function draft(body: unknown): Promise<State> {
  const started = await json(await call("POST", "/api/routines/draft", body));
  if (!started.id) return started;
  for (let i = 0; i < 200; i++) {
    const s = await json(await call("GET", `/api/routines/draft/${started.id}`));
    if (s.state !== "working") return s;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error("still working");
}

const GOOD = "Here you go:\n```yaml\n# every morning\nname: whatever\nsteps: [a]\n```\nHope it helps.";

describe("writing a routine from plain words", () => {
  beforeEach(() => fakes(`cat <<'EOF'\n${GOOD}\nEOF`));

  test("a model the person names is passed to omp as --model; none leaves omp to choose; a name that could be a flag is refused", async () => {
    const args = () => readFileSync(`${promptFile}.args`, "utf8").split("\n");
    await draft({ instruction: "run the tests", name: "nightly", model: "anthropic/claude-opus-5" });
    expect(args().slice(args().indexOf("--model"), args().indexOf("--model") + 2)).toEqual(["--model", "anthropic/claude-opus-5"]);
    await draft({ instruction: "run the tests", name: "nightly" });
    expect(args()).not.toContain("--model");
    for (const bad of ["--api-key=x", "a b", "x;rm"]) expect((await call("POST", "/api/routines/draft", { instruction: "x", model: bad })).status).toBe(400);
  });

  test("a project folder is told to the agent, and one that is not a full path is refused", async () => {
    await draft({ instruction: "run the tests", name: "nightly", project: "/code/shop" });
    expect(readFileSync(promptFile, "utf8")).toContain("lives in the project folder /code/shop");
    await draft({ instruction: "run the tests", name: "nightly" });
    expect(readFileSync(promptFile, "utf8")).not.toContain("lives in the project folder");
    expect((await call("POST", "/api/routines/draft", { instruction: "x", project: "relative" })).status).toBe(400);
  });

  test("the answer's YAML comes back under the asked name, read by em, and nothing is saved", async () => {
    const s = await draft({ instruction: "every morning, run the tests", name: "nightly" });
    expect(s).toMatchObject({ ok: true, state: "done", summary: "ok: nightly (1 steps)", yaml: "# every morning\nname: nightly\nsteps: [a]\n" });
    expect(s.problem).toBeUndefined();
    expect(existsSync(join(dir, "nightly.yml"))).toBe(false);
    const prompt = readFileSync(promptFile, "utf8");
    expect(prompt).toContain("every morning, run the tests");
    expect(prompt).toContain("name: jira-triage");
    expect(prompt).toContain("# an example");
    expect(prompt).not.toContain("Copy to somewhere");
  });

  test("changing a routine sends its current text, and the text comes back whole", async () => {
    const s = await draft({ instruction: "also on Fridays", yaml: "name: daily\nsteps: [keepme]\n", name: "daily" });
    expect(s.state).toBe("done");
    expect(readFileSync(promptFile, "utf8")).toContain("steps: [keepme]");
  });

  test("a refusal from em is fed back once, and the second answer is used", async () => {
    fakes(`case "$last" in *"was refused"*) printf '\`\`\`yaml\\nname: x\\nsteps: [fixed]\\n\`\`\`';; *) printf '\`\`\`yaml\\nname: x\\nBAD\\n\`\`\`';; esac`);
    const s = await draft({ instruction: "do it", name: "x" });
    expect(s).toMatchObject({ state: "done", yaml: "name: x\nsteps: [fixed]\n" });
    expect(s.problem).toBeUndefined();
    expect(readFileSync(promptFile, "utf8")).toContain("step 1: nope");
  });

  test("still refused after the second try: the text is returned with em's reason, to fix by hand", async () => {
    fakes(`printf '\`\`\`yaml\\nname: x\\nBAD\\n\`\`\`'`);
    const s = await draft({ instruction: "do it", name: "x" });
    expect(s.state).toBe("done");
    expect(s.yaml).toContain("BAD");
    expect(s.problem).toContain("step 1: nope");
  });

  test("an answer with no file, and an omp that fails, say so", async () => {
    fakes(`echo "I cannot do that."`);
    expect(await draft({ instruction: "do it" })).toMatchObject({ state: "failed", error: "The agent answered without a routine file." });
    fakes(`echo "no model configured" >&2; exit 1`);
    const s = await draft({ instruction: "do it" });
    expect(s.state).toBe("failed");
    expect(s.error).toContain("no model configured");
  });

  test("one at a time, and only for the write token with a sensible request", async () => {
    fakes(`sleep 1; cat <<'EOF'\n${GOOD}\nEOF`);
    const first = await json(await call("POST", "/api/routines/draft", { instruction: "a" }));
    expect(first.ok).toBe(true);
    expect((await call("POST", "/api/routines/draft", { instruction: "b" })).status).toBe(429);
    for (let i = 0; i < 100 && (await json(await call("GET", `/api/routines/draft/${first.id}`))).state === "working"; i++) await new Promise((r) => setTimeout(r, 50));
    expect((await call("POST", "/api/routines/draft", { instruction: "b" }, "Bearer nope")).status).toBe(401);
    expect((await call("GET", `/api/routines/draft/${first.id}`, undefined, "Bearer nope")).status).toBe(401);
    expect((await call("POST", "/api/routines/draft", { instruction: "  " })).status).toBe(400);
    expect((await call("POST", "/api/routines/draft", { instruction: "x".repeat(2001) })).status).toBe(400);
    expect((await call("POST", "/api/routines/draft", { instruction: "b", name: "../x" })).status).toBe(400);
    expect((await call("GET", "/api/routines/draft/nope")).status).toBe(404);
  });
});

describe("creating a routine from text", () => {
  beforeEach(() => fakes("true"));
  const make = (body: unknown) => call("POST", "/api/routines/new", body);

  test("em has to accept the text and its name has to be the asked one", async () => {
    expect((await make({ name: "nightly", yaml: "name: nightly\nBAD\n" })).status).toBe(422);
    expect((await make({ name: "nightly", yaml: "name: other\nsteps: [a]\n" })).status).toBe(422);
    expect(existsSync(join(dir, "nightly.yml"))).toBe(false);
    const ok = await json(await make({ name: "nightly", yaml: "name: nightly\nsteps: [a]\n" }));
    expect(ok.ok).toBe(true);
    expect(readFileSync(join(dir, "nightly.yml"), "utf8")).toBe("name: nightly\nsteps: [a]\n");
    expect((await make({ name: "nightly", yaml: "name: nightly\nsteps: [a]\n" })).status).toBe(409);
  });
});

import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import emRoutineAsk from "../extensions/em-routine-ask.ts";
import { askToAllow, describeCall, openGate, stepGates, waitForAnswer, waitMinutes } from "../extensions/routine-gate.ts";
import { parseGateFile } from "../mobile/gates.ts";

const tmp = mkdtempSync(join(tmpdir(), "em-routine-ask-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

let n = 0;
const fresh = () => {
  const dir = join(tmp, `gates${n++}`);
  return { dir, env: { EM_GATES_DIR: dir, EM_ROUTINE: "em-pi-features", EM_RUN_KEY: "2026-12-07#3", EM_STEP_ID: "implement", EM_ASK_TIMEOUT_MIN: "1" } };
};
const files = (dir: string) => readdirSync(dir).filter((f) => f.endsWith(".json"));
const read = (dir: string, f: string) => JSON.parse(readFileSync(join(dir, f), "utf8")) as Record<string, unknown>;
/** The phone's answer: what `answer_gate` writes. */
const answer = (dir: string, f: string, a: Record<string, unknown>) => writeFileSync(join(dir, f), JSON.stringify({ ...read(dir, f), status: "answered", answer: { by: "phone", at: new Date().toISOString(), ...a } }));
/** A clock that moves only when the waiter sleeps, so a wait of minutes takes no time and nothing polls for real. */
const clock = (onSleep?: () => void) => {
  let t = Date.now();
  return { now: () => t, sleep: async (ms: number) => { t += ms; onSleep?.(); } };
};

describe("the gate an agent opens", () => {
  test("only a step that em named is a routine step", () => {
    expect(stepGates({})).toBeNull();
    expect(stepGates({ EM_GATES_DIR: "/x", EM_ROUTINE: "r", EM_RUN_KEY: "k" })).toBeNull();
    expect(stepGates(fresh().env)).toMatchObject({ routine: "em-pi-features", run: "2026-12-07#3", step: "implement" });
  });

  test("the file is one the phone accepts, keyed by the step, with its options and an end", () => {
    const { dir, env } = fresh();
    const at = stepGates(env)!;
    const id = openGate(at, { title: "Which?", body: "pick one", options: [{ id: "o1", label: "A", detail: "first" }, { id: "o2", label: "B" }] });
    const f = files(dir)[0]!;
    expect(f).toBe(`${id}.json`);
    const g = parseGateFile(readFileSync(join(dir, f), "utf8"), id);
    expect(g).toMatchObject({ routine: "em-pi-features", run: "2026-12-07#3", step: "implement", title: "Which?", multi: false, min: 1, status: "open", options: [{ id: "o1", label: "A", detail: "first" }, { id: "o2", label: "B" }] });
    expect(Date.parse(g!.expires!)).toBeGreaterThan(Date.parse(g!.created));
  });

  test("a question answered by typing carries its limits; two gates never share an id", () => {
    const { dir, env } = fresh();
    const at = stepGates(env)!;
    const a = openGate(at, { title: "t", body: "", options: [], text: { max: 300, placeholder: "type" } });
    const b = openGate(at, { title: "t", body: "", options: [], text: { max: 300 } });
    expect(a).not.toBe(b);
    expect(read(dir, `${a}.json`)).toMatchObject({ input: "text", max: 300, placeholder: "type", options: [] });
    expect(parseGateFile(readFileSync(join(dir, `${a}.json`), "utf8"), a)).not.toBeNull();
  });

  test("the wait is bounded: 1 to 720 minutes, 45 when unset or nonsense", () => {
    expect(waitMinutes({})).toBe(45);
    expect(waitMinutes({ EM_ASK_TIMEOUT_MIN: "90" })).toBe(90);
    for (const bad of ["0", "-3", "abc", "9999"]) expect(waitMinutes({ EM_ASK_TIMEOUT_MIN: bad })).toBe(45);
  });
});

describe("waiting for the person", () => {
  test("an answer written while the agent waits is what it gets", async () => {
    const { dir, env } = fresh();
    const at = stepGates(env)!;
    const id = openGate(at, { title: "t", body: "", options: [{ id: "o1", label: "A" }] });
    let polls = 0;
    const c = clock(() => { if (++polls === 3) answer(dir, `${id}.json`, { selected: ["o1"] }); });
    expect(await waitForAnswer(at, id, { timeoutMs: 600_000, ...c })).toEqual({ kind: "answered", selected: ["o1"] });
  });

  test("when nobody answers in time the gate is closed so it leaves the phone, and the agent is told", async () => {
    const { dir, env } = fresh();
    const at = stepGates(env)!;
    const id = openGate(at, { title: "t", body: "", options: [{ id: "o1", label: "A" }] });
    expect(await waitForAnswer(at, id, { timeoutMs: 10_000, ...clock() })).toEqual({ kind: "none", why: "timeout" });
    expect(read(dir, `${id}.json`).status).toBe("expired");
  });

  test("an answer that arrives at the last moment is not turned into a timeout", async () => {
    const { dir, env } = fresh();
    const at = stepGates(env)!;
    const id = openGate(at, { title: "t", body: "", options: [{ id: "o1", label: "A" }] });
    answer(dir, `${id}.json`, { selected: ["o1"] });
    expect(await waitForAnswer(at, id, { timeoutMs: 0, ...clock() })).toMatchObject({ kind: "answered" });
  });

  test("a stopped agent cancels its question", async () => {
    const { dir, env } = fresh();
    const at = stepGates(env)!;
    const id = openGate(at, { title: "t", body: "", options: [{ id: "o1", label: "A" }] });
    const stop = new AbortController();
    stop.abort();
    expect(await waitForAnswer(at, id, { timeoutMs: 600_000, signal: stop.signal, ...clock() })).toEqual({ kind: "none", why: "aborted" });
    expect(read(dir, `${id}.json`).status).toBe("cancelled");
  });
});

describe("allowing a command", () => {
  const phone = (dir: string, selected: string[]) => () => {
    const f = files(dir)[0];
    if (f && read(dir, f).status === "open") answer(dir, f, { selected });
  };

  test("outside a routine step there is nobody to ask", async () => {
    expect(await askToAllow("rm -rf x", "why", {})).toBeNull();
  });

  test("Approve allows, Deny refuses, silence is neither", async () => {
    for (const [pick, want] of [["approve", "approved"], ["deny", "denied"]] as const) {
      const { dir, env } = fresh();
      expect(await askToAllow("git push --force", "rewrites history", env, clock(phone(dir, [pick])))).toBe(want);
    }
    const quiet = fresh();
    expect(await askToAllow("git push --force", "rewrites history", quiet.env, clock())).toBe("none");
  });

  test("the question shows the command and why, with only Approve and Deny", async () => {
    const { dir, env } = fresh();
    await askToAllow("psql -c 'DROP TABLE t'", "drops a table", env, clock());
    const g = read(dir, files(dir)[0]!);
    expect(g.title).toBe("Allow this command?");
    expect(g.body).toContain("psql -c 'DROP TABLE t'");
    expect(g.body).toContain("drops a table");
    expect((g.options as { id: string }[]).map((o) => o.id)).toEqual(["approve", "deny"]);
  });
});

// The tool waits on a real file and polls it every 2 s, so these tests need a real short delay to see the gate it wrote before they
// answer it; nothing here can be advanced by a fake clock.
describe("the ask tool", () => {
  type Tool = { name: string; execute: (id: string, p: unknown, signal?: AbortSignal) => Promise<{ content: { text: string }[] }> };
  const register = (env: Record<string, string>): Tool | null => {
    const saved = { ...process.env };
    Object.assign(process.env, env);
    let tool: Tool | null = null;
    try {
      emRoutineAsk({ registerTool: (t: unknown) => (tool = t as Tool) } as never);
    } finally {
      for (const k of Object.keys(env)) delete process.env[k];
      Object.assign(process.env, saved);
    }
    return tool;
  };

  test("it exists only inside a routine step, so a person's own terminal keeps omp's ask", () => {
    expect(register({})).toBeNull();
    expect(register(fresh().env)?.name).toBe("ask");
  });

  test("a question reaches the phone with its options and a way to type, and the chosen label comes back", async () => {
    const { dir, env } = fresh();
    const tool = register(env)!;
    const asked = tool.execute("1", { questions: [{ id: "scope", question: "Which scope?", header: "SDD", options: [{ label: "Small", description: "one file" }, { label: "Large" }], recommended: 0 }] });
    // The agent is waiting on the gate; the phone answers the second option.
    let f = files(dir)[0];
    for (let i = 0; i < 200 && !f; i++) { await Bun.sleep(10); f = files(dir)[0]; }
    const g = read(dir, f!);
    expect(g.title).toBe("SDD: Which scope?");
    expect((g.options as { id: string; label: string; detail?: string }[]).map((o) => [o.id, o.label])).toEqual([["o1", "Small (Recommended)"], ["o2", "Large"], ["other", "Something else (I will type it)"]]);
    answer(dir, f!, { selected: ["o2"] });
    const r = await asked;
    expect(r.content[0]!.text).toContain('scope: Which scope?');
    expect(r.content[0]!.text).toContain('The person selected: "Large"');
  }, 10_000);

  test("Something else opens a second question to type into, and the typed text comes back", async () => {
    const { dir, env } = fresh();
    const tool = register(env)!;
    const asked = tool.execute("1", { questions: [{ id: "q", question: "Name?", options: [{ label: "A" }] }] });
    const wait = async (count: number) => { for (let i = 0; i < 300 && files(dir).length < count; i++) await Bun.sleep(10); };
    await wait(1);
    answer(dir, files(dir)[0]!, { selected: ["other"] });
    await wait(2);
    const typed = files(dir).find((f) => read(dir, f).input === "text")!;
    answer(dir, typed, { selected: [], text: "Orion" });
    expect((await asked).content[0]!.text).toContain("wrote: Orion");
  }, 10_000);
});

describe("describeCall", () => {
  test("a shell command is shown as typed, any other tool by name and arguments", () => {
    expect(describeCall("bash", { command: "git clean -fd" })).toBe("git clean -fd");
    expect(describeCall("read", { path: "/home/x/.ssh/id_rsa" })).toBe('read {"path":"/home/x/.ssh/id_rsa"}');
    expect(describeCall("read", undefined)).toBe("read {}");
    expect(describeCall("write", { content: "x".repeat(2000) })).toHaveLength(600);
  });
});

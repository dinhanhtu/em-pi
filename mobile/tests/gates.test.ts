import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { answerGate } from "../gate-answer.ts";
import { gatesDir, listGates, parseGateFile } from "../gates.ts";

const tmp = mkdtempSync(join(tmpdir(), "em-gates-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

let seq = 0;
const makeDir = () => {
  const d = join(tmp, `d${seq++}`);
  mkdirSync(d, { recursive: true });
  return d;
};

const gate = (id: string, overrides: Record<string, unknown> = {}) => ({
  v: 1,
  id,
  routine: "jira-morning",
  run: "2026-12-06",
  step: "pick",
  title: "Pick a ticket",
  body: "Three tickets open",
  options: [{ id: "PKF-1", label: "PKF-1 Fix login" }, { id: "PKF-2", label: "PKF-2 Bug" }],
  multi: true,
  min: 0,
  created: new Date().toISOString(),
  expires: null,
  status: "open",
  answer: null,
  ...overrides,
});

const writeGate = (dir: string, id: string, obj: Record<string, unknown> = {}) => {
  writeFileSync(join(dir, `${id}.json`), JSON.stringify(gate(id, obj)));
};

describe("parseGateFile", () => {
  test("parses a valid gate", () => {
    const g = parseGateFile(JSON.stringify(gate("abc")), "abc");
    expect(g?.id).toBe("abc");
    expect(g?.v).toBe(1);
  });

  test("rejects wrong v", () => {
    expect(parseGateFile(JSON.stringify({ ...gate("x"), v: 2 }), "x")).toBeNull();
  });

  test("rejects id that does not match filename", () => {
    expect(parseGateFile(JSON.stringify(gate("abc")), "xyz")).toBeNull();
  });

  test("rejects id that fails the regex", () => {
    const bad = JSON.stringify({ ...gate("bad id"), id: "bad id" });
    expect(parseGateFile(bad, "bad id")).toBeNull();
  });

  test("rejects options not an array", () => {
    expect(parseGateFile(JSON.stringify({ ...gate("x"), options: "oops" }), "x")).toBeNull();
  });

  test("rejects options with non-string id or label", () => {
    expect(parseGateFile(JSON.stringify({ ...gate("x"), options: [{ id: 1, label: "ok" }] }), "x")).toBeNull();
  });

  test("rejects options exceeding 100", () => {
    const opts = Array.from({ length: 101 }, (_, i) => ({ id: `o${i}`, label: `Option ${i}` }));
    expect(parseGateFile(JSON.stringify({ ...gate("x"), options: opts }), "x")).toBeNull();
  });

  test("rejects unknown status", () => {
    expect(parseGateFile(JSON.stringify({ ...gate("x"), status: "pending" }), "x")).toBeNull();
  });

  test("accepts all valid statuses", () => {
    const statuses = ["open", "answered", "expired", "cancelled"] as const;
    for (const status of statuses) {
      expect(parseGateFile(JSON.stringify({ ...gate("x"), status }), "x")?.status).toBe(status);
    }
  });

  test("accepts gates with unknown extra fields", () => {
    const g = parseGateFile(JSON.stringify({ ...gate("x"), extraField: "hello", nested: { a: 1 } }), "x");
    expect(g).not.toBeNull();
    expect((g as Record<string, unknown>).extraField).toBe("hello");
  });
});

describe("listGates", () => {
  test("returns empty for missing directory", () => {
    expect(listGates(join(tmp, "nonexistent"))).toEqual([]);
  });

  test("open gates newest-created first, then 10 recent done ones", () => {
    const dir = makeDir();
    writeGate(dir, "g1", { created: "2026-12-06T08:00:00Z" });
    writeGate(dir, "g2", { created: "2026-12-06T09:00:00Z" });
    writeGate(dir, "g3", { status: "answered", answer: { selected: ["PKF-1"], by: "phone", at: "2026-12-06T10:00:00Z" } });
    const list = listGates(dir);
    expect(list[0]?.id).toBe("g2"); // newest open first
    expect(list[1]?.id).toBe("g1");
    expect(list[2]?.id).toBe("g3"); // done last
  });

  test("caps at 10 done gates", () => {
    const dir = makeDir();
    for (let i = 0; i < 15; i++) {
      writeGate(dir, `done${i}`, {
        status: "answered",
        answer: { selected: [], by: "phone", at: `2026-12-06T${String(i).padStart(2, "0")}:00:00Z` },
      });
    }
    const list = listGates(dir);
    const done = list.filter((g) => g.status === "answered");
    expect(done).toHaveLength(10);
  });

  test("skips files with bad names, non-.json files, and invalid JSON", () => {
    const dir = makeDir();
    writeFileSync(join(dir, "not-json.json"), "not json");
    writeFileSync(join(dir, "note.txt"), "ignore me");
    writeGate(dir, "good-gate");
    const list = listGates(dir);
    expect(list).toHaveLength(1);
    expect(list[0]?.id).toBe("good-gate");
  });

  test("caps title to 200, body to 2000, label to 200, detail to 400", () => {
    const dir = makeDir();
    writeFileSync(
      join(dir, "caps.json"),
      JSON.stringify({
        ...gate("caps"),
        title: "T".repeat(300),
        body: "B".repeat(3000),
        options: [{ id: "o1", label: "L".repeat(300), detail: "D".repeat(600) }],
      }),
    );
    const [g] = listGates(dir);
    expect(g?.title).toHaveLength(200);
    expect(g?.body).toHaveLength(2000);
    expect(g?.options[0]?.label).toHaveLength(200);
    expect(g?.options[0]?.detail).toHaveLength(400);
  });

  test("an open gate past its expiry lists as expired; one before it stays open", () => {
    const dir = makeDir();
    writeGate(dir, "old", { expires: new Date(Date.now() - 60_000).toISOString() });
    writeGate(dir, "fresh", { expires: new Date(Date.now() + 60_000).toISOString() });
    writeGate(dir, "forever");
    const list = listGates(dir);
    expect(list.find((g) => g.id === "old")?.status).toBe("expired");
    expect(list.find((g) => g.id === "fresh")?.status).toBe("open");
    expect(list.find((g) => g.id === "forever")?.status).toBe("open");
  });
});

describe("answerGate", () => {
  test("answers an open gate with valid selection", () => {
    const dir = makeDir();
    writeGate(dir, "ans1");
    const r = answerGate("ans1", ["PKF-1"], "phone", dir);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.gate.status).toBe("answered");
    expect(r.gate.answer?.selected).toEqual(["PKF-1"]);
    expect(r.gate.answer?.by).toBe("phone");
  });

  test("writes the file with mode 0o600 and no tmp file left behind", () => {
    const dir = makeDir();
    writeGate(dir, "ans2");
    answerGate("ans2", [], "phone", dir); // min:0 so empty is ok
    const mode = statSync(join(dir, "ans2.json")).mode & 0o777;
    expect(mode.toString(8)).toBe("600");
    // no .tmp file left
    const files = readdirSync(dir);
    expect(files.some((f) => f.endsWith(".tmp"))).toBe(false);
  });

  test("preserves unknown fields on rewrite", () => {
    const dir = makeDir();
    writeFileSync(join(dir, "extra.json"), JSON.stringify({ ...gate("extra"), customField: "keep-me" }));
    const r = answerGate("extra", ["PKF-1"], "phone", dir);
    expect(r.ok).toBe(true);
    const raw = JSON.parse(readFileSync(join(dir, "extra.json"), "utf8"));
    expect(raw.customField).toBe("keep-me");
  });

  test("returns 404 for unknown gate", () => {
    const r = answerGate("no-such", [], "phone", makeDir());
    expect(r).toMatchObject({ ok: false, status: 404 });
  });

  test("returns 409 for already-answered gate", () => {
    const dir = makeDir();
    writeGate(dir, "done1", { status: "answered", answer: { selected: ["PKF-1"], by: "phone", at: new Date().toISOString() } });
    expect(answerGate("done1", ["PKF-1"], "phone", dir)).toMatchObject({ ok: false, status: 409, error: "not open" });
  });

  test("returns 409 when past expiry", () => {
    const dir = makeDir();
    writeGate(dir, "expired1", { expires: "2020-01-01T00:00:00Z" });
    expect(answerGate("expired1", [], "phone", dir)).toMatchObject({ ok: false, status: 409, error: "expired" });
  });

  test("returns 400 for unknown option id", () => {
    const dir = makeDir();
    writeGate(dir, "bad1");
    expect(answerGate("bad1", ["NOPE"], "phone", dir)).toMatchObject({ ok: false, status: 400 });
  });

  test("returns 400 for duplicate options in selection", () => {
    const dir = makeDir();
    writeGate(dir, "dup1", { multi: true });
    expect(answerGate("dup1", ["PKF-1", "PKF-1"], "phone", dir)).toMatchObject({ ok: false, status: 400 });
  });

  test("returns 400 when min not satisfied", () => {
    const dir = makeDir();
    writeGate(dir, "min1", { min: 1 });
    expect(answerGate("min1", [], "phone", dir)).toMatchObject({ ok: false, status: 400 });
  });

  test("returns 400 when multi:false but >1 selected", () => {
    const dir = makeDir();
    writeGate(dir, "multi1", { multi: false, min: 0 });
    expect(answerGate("multi1", ["PKF-1", "PKF-2"], "phone", dir)).toMatchObject({ ok: false, status: 400 });
  });

  test("returns 404 for bad id", () => {
    expect(answerGate("bad id!", [], "phone", makeDir())).toMatchObject({ ok: false, status: 404 });
  });
});

describe("gatesDir", () => {
  test("honours EM_ROUTINES_STATE", () => {
    const orig = process.env.EM_ROUTINES_STATE;
    process.env.EM_ROUTINES_STATE = "/custom/state";
    try {
      expect(gatesDir()).toBe("/custom/state/gates");
    } finally {
      if (orig === undefined) delete process.env.EM_ROUTINES_STATE;
      else process.env.EM_ROUTINES_STATE = orig;
    }
  });
});

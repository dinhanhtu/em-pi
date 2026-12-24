import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { callCases, checkPhrasings, type Phrasing } from "../data/calls.ts";
import type { Case } from "../data/case.ts";
import { rng } from "../data/label.ts";
import { miscCases } from "../data/misc.ts";
import { toRow } from "../data/sft.ts";
import { balanced } from "../data/v1.ts";
import { fromFile } from "../harness/preds.ts";
import { score } from "../harness/score.ts";
import { END } from "../steward/prompt.ts";
import { indexOf, retrieve } from "../steward/retrieve.ts";
import { CATALOG, WORLD } from "./fixture.ts";

const PH: Phrasing[] = [
  { id: "GET /api/panes/:id/account", en: ["which account is {id} on", "what account is {id} on", "how much is left for {id}", "account of {id}"], vi: ["{id} dùng tài khoản nào", "{id} đang dùng tài khoản nào"] },
  { id: "POST /api/panes/:id/send", en: ["send {text} to {id}", "type {text} into {id}"], vi: [] },
  { id: "skill archify", en: ["sketch the flow", "draw how the login flow works", "diagram the checkout", "show me the architecture"], vi: ["vẽ sơ đồ", "vẽ sơ đồ luồng đăng nhập", "vẽ kiến trúc"] },
];
const all = (): boolean => true;

describe("checkPhrasings", () => {
  test("accepts sentences with every required slot and no others", () => {
    expect(checkPhrasings(PH, CATALOG)).toEqual([]);
  });

  test("names a missing required slot, an unknown slot and an unknown entry", () => {
    const bad: Phrasing[] = [
      { id: "POST /api/panes/:id/send", en: ["type something into {id}"], vi: [] },
      { id: "em restart", en: ["restart {name}"], vi: [] },
      { id: "em nothing", en: ["x"], vi: [] },
    ];
    expect(checkPhrasings(bad, CATALOG)).toEqual([
      'POST /api/panes/:id/send: "type something into {id}" lacks {text}',
      'em restart: "restart {name}" has unknown {name}',
      "em nothing: not in the catalog",
    ]);
  });
});

describe("callCases", () => {
  const cases = callCases(PH, CATALOG, rng(5), all, ["do it"]);

  test("a project said in the sentence is sent as that project's pane", () => {
    for (const c of cases.filter((x) => x.expect.do === "call")) {
      const d = c.expect as Extract<Case["expect"], { do: "call" }>;
      const pane = c.scene.panes.find((p) => p.id === d.args.id);
      expect(pane).toBeDefined();
      expect(c.message).toContain(pane!.project);
      expect(c.message).not.toContain("{");
    }
  });

  test("a skill sentence goes to the project it names, to the only pane, or is asked about when several panes could own it", () => {
    const skill = cases.filter((c) => c.id.startsWith("c-skill-archify"));
    expect(skill.length).toBeGreaterThan(0);
    for (const c of skill) {
      const d = c.expect;
      if (d.do === "forward") expect(c.scene.panes.some((p) => p.id === d.pane)).toBe(true);
      if (d.do === "start") expect(c.scene.panes.some((p) => p.project === d.project)).toBe(false);
      if (d.do === "ask") expect(c.scene.panes.length).toBeGreaterThan(1);
    }
    expect(skill.some((c) => c.expect.do === "ask" || c.expect.do === "forward")).toBe(true);
  });

  test("the keep filter splits sentences between training and dev", () => {
    const some = callCases(PH, CATALOG, rng(5), (s) => s.includes("account"), ["x"]);
    expect(some.every((c) => c.message.includes("account") || c.id.includes("skill"))).toBe(true);
    expect(some.length).toBeLessThan(cases.length);
  });
});

describe("miscCases", () => {
  test("a doc to open is one the scene lists, and a refusal is the right kind", () => {
    const cs = miscCases(40, rng(2), ["x"]);
    for (const c of cs.filter((x) => x.expect.do === "show")) expect(c.scene.docs).toContain((c.expect as { doc: string }).doc);
    expect(new Set(cs.filter((x) => x.expect.do === "ask").map((x) => (x.expect as { why: string }).why))).toEqual(new Set(["not_understood", "what_to_do"]));
  });
});

describe("toRow", () => {
  const ix = indexOf(CATALOG);
  const c: Case = { id: "k", message: "zzzz qqqq", scene: WORLD, expect: { do: "call", tool: "em restart", args: {} }, source: "template" };

  test("training shows the right entry even when retrieval missed it, dev does not", () => {
    expect(retrieve(ix, c.message)).toEqual([]);
    expect(toRow(c, CATALOG, ix, true).prompt).toContain("em restart");
    expect(toRow(c, CATALOG, ix, false).prompt).not.toContain("em restart");
  });

  test("the model reads to a marker and writes the decision as JSON", () => {
    const row = toRow(c, CATALOG, ix, false);
    expect(row.prompt.endsWith(END)).toBe(true);
    expect(JSON.parse(row.completion)).toEqual(c.expect);
  });
});

describe("balanced", () => {
  test("no kind takes more than its share", () => {
    const mk = (do_: "ask" | "show", i: number): Case => ({ id: `${do_}${i}`, message: "m", scene: WORLD, expect: do_ === "ask" ? { do: "ask", why: "which_pane" } : { do: "show", doc: "Routines" }, source: "template" });
    const cs = [...Array.from({ length: 50 }, (_, i) => mk("ask", i)), ...Array.from({ length: 5 }, (_, i) => mk("show", i))];
    const got = balanced(cs, 20, rng(1));
    expect(got.filter((c) => c.expect.do === "ask")).toHaveLength(10);
    expect(got.filter((c) => c.expect.do === "show")).toHaveLength(5);
  });
});

describe("fromFile", () => {
  test("replays a model's lines, and text that is not JSON scores as invalid", async () => {
    const path = join(mkdtempSync(join(tmpdir(), "preds-")), "p.jsonl");
    writeFileSync(path, [{ id: "a", completion: '{"do":"ask","why":"which_pane"}' }, { id: "b", completion: '{"do":"ask","why' }].map((l) => JSON.stringify(l)).join("\n"));
    const decide = fromFile(path);
    const mk = (id: string): Case => ({ id, message: "m", scene: WORLD, expect: { do: "ask", why: "which_pane" }, source: "seed" });
    const ix = indexOf(CATALOG);
    expect(score(mk("a"), await decide(mk("a"), WORLD, ix), WORLD).exact).toBe(true);
    expect(score(mk("b"), await decide(mk("b"), WORLD, ix), WORLD)).toMatchObject({ valid: false, exact: false });
    expect(score(mk("c"), await decide(mk("c"), WORLD, ix), WORLD).valid).toBe(false);
  });
});

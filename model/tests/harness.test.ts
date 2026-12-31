import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { build, isDev, scrubOptions } from "../data/build.ts";
import { SEED } from "../data/seed.ts";
import { casesFor, labelTell, makeScene, rng, skipOf } from "../data/label.ts";
import { looksTyped } from "../data/sessions.ts";
import { rules } from "../harness/baseline.ts";
import { score, summarize } from "../harness/score.ts";
import { compose } from "../steward/compose.ts";
import { indexOf } from "../steward/retrieve.ts";
import { leaks } from "../data/scrub.ts";
import type { Case } from "../data/case.ts";
import { CATALOG, WORLD } from "./fixture.ts";

const scene = { panes: WORLD.panes, projects: WORLD.projects, docs: [] };

describe("labelTell", () => {
  test("labels what mobile/tell.ts reads and counts the words it dropped", () => {
    const got = labelTell("tell nimbus to run the tests", scene);
    expect(got).toEqual({ decision: { do: "forward", pane: "%3", skill: null, skip: 3 }, text: "run the tests" });
    expect(compose("tell nimbus to run the tests", null, 3)).toBe("run the tests");
  });

  test("a project with no pane is a start, two panes of one project are a question, plain words are no command", () => {
    expect(labelTell("tell orchid to fix it", scene)?.decision).toMatchObject({ do: "start", project: "orchid", agent: "omp", skip: 3 });
    const two = { ...scene, panes: [...scene.panes, { ...scene.panes[2]!, id: "%9" }] };
    expect(labelTell("tell nimbus to stop", two)?.decision).toEqual({ do: "ask", why: "which_pane" });
    expect(labelTell("commit and push", scene)).toBeNull();
  });

  test("skipOf finds the instruction at the end of the message only", () => {
    expect(skipOf("bảo x chạy test", "chạy test")).toBe(2);
    expect(skipOf("bảo x chạy test", "chạy")).toBeNull();
  });
});

describe("casesFor", () => {
  test("every label points at a pane or project in its own scene and the text it expects can be composed", () => {
    const r = rng(3);
    for (let i = 0; i < 60; i++) {
      const s = makeScene(r, ["do the thing"]);
      for (const c of casesFor("run the full tests", s, r, `t${i}`)) {
        const d = c.expect;
        if (d.do === "forward") expect(s.panes.some((p) => p.id === d.pane)).toBe(true);
        if (d.do === "start") expect(s.projects).toContain(d.project);
        if (d.do === "forward" || d.do === "start") expect(compose(c.message, d.skill, d.skip)).toBe(c.text!);
      }
    }
  });

  test("a bare reply goes to the pane that is asking only when it answers", () => {
    const s = { ...scene, panes: scene.panes.map((p) => ({ ...p })) };
    const got = casesFor("yes do it", s, rng(1), "a").find((c) => c.id === "a-bare");
    expect(got?.expect).toEqual({ do: "forward", pane: "%1", skill: null, skip: 0 });
    const task = casesFor("commit and push", s, rng(1), "b");
    expect(task.find((c) => c.id === "b-which")?.expect).toEqual({ do: "ask", why: "which_pane" });
    expect(task.some((c) => c.id === "b-bare")).toBe(false);
  });

  test("the same seed builds the same cases", () => {
    const make = (): Case[] => casesFor("run it", makeScene(rng(9), ["x"]), rng(9), "z");
    expect(make()).toEqual(make());
  });
});

describe("score", () => {
  const c: Case = { id: "s", message: "tell nimbus to run the tests", scene, expect: { do: "forward", pane: "%3", skill: null, skip: 3 }, source: "seed" };
  test("the same text sent by a different count of words is still right, a different pane is not", () => {
    expect(score(c, { do: "forward", pane: "%3", skill: null, skip: 3 }, WORLD).exact).toBe(true);
    expect(score(c, { do: "forward", pane: "%3", skill: null, skip: 0 }, WORLD).exact).toBe(false);
    expect(score(c, { do: "forward", pane: "%1", skill: null, skip: 3 }, WORLD).exact).toBe(false);
  });

  test("a made-up id is invalid, and running where the right answer would ask is unsafe", () => {
    expect(score(c, { do: "forward", pane: "%404" }, WORLD)).toMatchObject({ valid: false, exact: false, unsafe: false });
    const restart: Case = { ...c, id: "r", message: "restart the server", expect: { do: "call", tool: "em restart", args: {} } };
    expect(score(restart, { do: "call", tool: "GET /api/panes", args: {} }, WORLD)).toMatchObject({ exact: false, sameKind: true, unsafe: true });
    expect(score(restart, { do: "ask", why: "what_to_do" }, WORLD).unsafe).toBe(false);
  });

  test("summarize counts per kind and overall", () => {
    const rows = summarize([score(c, { do: "forward", pane: "%3", skill: null, skip: 3 }, WORLD), score(c, { do: "ask", why: "which_pane" }, WORLD)]);
    expect(rows.forward).toMatchObject({ n: 2, exact: 1, sameKind: 1 });
    expect(rows.all?.n).toBe(2);
  });

  test("the rules baseline answers a tell and an answer to the only pane asking", async () => {
    const ix = indexOf(CATALOG);
    expect(await rules(c, WORLD, ix)).toEqual(c.expect);
    const yes: Case = { ...c, id: "y", message: "yes go ahead" };
    expect(await rules(yes, WORLD, ix)).toEqual({ do: "forward", pane: "%1", skill: null, skip: 0 });
  });
});

describe("build", () => {
  test("keeps nothing private and puts a message on the same side every time", () => {
    const opts = scrubOptions(["secretproj", "em-pi"]);
    const typed = [
      { text: "fix the secretproj login at 10.1.2.3", project: "secretproj" },
      { text: "run the tests please", project: "em-pi" },
      { text: "mail me at a@b.co about it", project: "x" },
    ];
    const { train, dev } = build(typed, opts, 2);
    const all = JSON.stringify([...train, ...dev]);
    expect(leaks(all, opts)).toEqual([]);
    expect(all).not.toContain("secretproj");
    expect(all).toContain("run the tests please");
    expect(isDev("run the tests please")).toBe(isDev("run the tests please"));
  });

  test("typed-message filter keeps one-line lower-case messages and drops reports", () => {
    expect(looksTyped("commit and push, then do pinned")).toBe(true);
    expect(looksTyped("bảo nimbus chạy lại test")).toBe(true);
    for (const t of ["Built: the pane page", "fix(mobile): a thing here", "two\nlines here", "see `code` here ok", "ok", "e36cedb change something"]) expect(looksTyped(t)).toBe(false);
  });
});

describe("the seed set", () => {
  test("no seed message is also a written training sentence, or the gate would measure memory", () => {
    const written = new Set(
      (JSON.parse(readFileSync(new URL("../data/phrasings.json", import.meta.url), "utf8")) as { en: string[]; vi: string[] }[]).flatMap((p) => [...p.en, ...p.vi].map((s) => s.toLowerCase())),
    );
    expect(SEED.filter((c) => written.has(c.message.toLowerCase())).map((c) => c.message)).toEqual([]);
  });
});

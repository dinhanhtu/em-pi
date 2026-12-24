import { describe, expect, test } from "bun:test";
import { compose } from "../steward/compose.ts";
import { parseDecision, type Decision } from "../steward/decision.ts";
import { gate } from "../steward/policy.ts";
import { buildPrompt } from "../steward/prompt.ts";
import { indexOf, retrieve } from "../steward/retrieve.ts";
import { CATALOG, WORLD } from "./fixture.ts";

const ok = (raw: unknown): Decision => {
  const p = parseDecision(raw, WORLD);
  if (!p.ok) throw new Error(p.error);
  return p.decision;
};
const err = (raw: unknown): string => {
  const p = parseDecision(raw, WORLD);
  return p.ok ? "accepted" : p.error;
};

describe("parseDecision", () => {
  test("accepts each kind with ids from the world", () => {
    expect(ok({ do: "forward", pane: "%3", skill: "sdd-fix", skip: 3 })).toEqual({ do: "forward", pane: "%3", skill: "sdd-fix", skip: 3 });
    expect(ok({ do: "start", project: "orchid", agent: "claude" })).toEqual({ do: "start", project: "orchid", agent: "claude", skill: null, skip: 0 });
    expect(ok({ do: "call", tool: "GET /api/panes/:id/account", args: { id: "%2" } }).do).toBe("call");
    expect(ok({ do: "show", doc: "Routines" })).toEqual({ do: "show", doc: "Routines" });
    expect(ok({ do: "ask", why: "which_pane" })).toEqual({ do: "ask", why: "which_pane" });
  });

  test("rejects an id the model made up", () => {
    expect(err({ do: "forward", pane: "%99", skill: null })).toBe("unknown pane");
    expect(err({ do: "forward", pane: "%1", skill: "rm-everything" })).toBe("unknown skill");
    expect(err({ do: "start", project: "secret", agent: "omp" })).toBe("unknown project");
    expect(err({ do: "start", project: "orchid", agent: "bash" })).toBe("unknown agent");
    expect(err({ do: "call", tool: "DELETE /api/everything", args: {} })).toBe("unknown tool");
    expect(err({ do: "call", tool: "skill archify", args: {} })).toBe("unknown tool");
    expect(err({ do: "show", doc: "Passwords" })).toBe("unknown doc");
  });

  test("a call must name the tool's arguments, including every :id of its path", () => {
    expect(err({ do: "call", tool: "GET /api/panes/:id/account", args: {} })).toBe("GET /api/panes/:id/account needs id");
    expect(err({ do: "call", tool: "POST /api/panes/:id/send", args: { id: "%1" } })).toBe("POST /api/panes/:id/send needs text");
    expect(err({ do: "call", tool: "GET /api/panes", args: { sneaky: "x" } })).toBe("GET /api/panes has no argument sneaky");
    expect(err({ do: "call", tool: "em security-scan", args: { path: 1 } })).toBe("args must be strings");
    expect(ok({ do: "call", tool: "em security-scan", args: {} }).do).toBe("call");
  });

  test("skip is a small whole number", () => {
    for (const skip of [-1, 2.5, 13, "3"]) expect(err({ do: "forward", pane: "%1", skill: null, skip })).toBe("bad skip");
  });

  test("anything that is not an object with a known verb is refused", () => {
    for (const raw of [null, "forward", [], { do: "rm" }, {}]) expect(err(raw)).not.toBe("accepted");
  });
});

describe("gate", () => {
  test("asks before typing into a working pane or one that is asking", () => {
    expect(gate({ do: "forward", pane: "%3", skill: null, skip: 0 }, WORLD).kind).toBe("run");
    expect(gate({ do: "forward", pane: "%2", skill: null, skip: 0 }, WORLD)).toMatchObject({ kind: "confirm", reason: expect.stringContaining("working") });
    expect(gate({ do: "forward", pane: "%1", skill: null, skip: 0 }, WORLD)).toMatchObject({ kind: "confirm", reason: expect.stringContaining("asking") });
  });

  test("asks before a tool the catalog marks as changing something", () => {
    expect(gate({ do: "call", tool: "em restart", args: {} }, WORLD).kind).toBe("confirm");
    expect(gate({ do: "call", tool: "GET /api/panes", args: {} }, WORLD).kind).toBe("run");
  });

  test("refuses a pane that closed after the model looked", () => {
    expect(gate({ do: "forward", pane: "%404", skill: null, skip: 0 }, WORLD).kind).toBe("refuse");
  });
});

describe("compose", () => {
  test("drops the addressing words and adds one fixed sentence for a skill", () => {
    expect(compose("tell nimbus to run   the tests", null, 3)).toBe("run the tests");
    expect(compose("fix the login", "sdd-fix")).toBe("fix the login (use the sdd-fix skill)");
  });

  test("nothing left to send is not sent, and a long message is cut before the hint", () => {
    expect(compose("tell nimbus", null, 2)).toBeNull();
    const long = compose("x ".repeat(5000), "sdd-fix")!;
    expect(long.endsWith("(use the sdd-fix skill)")).toBe(true);
    expect(long.length).toBeLessThanOrEqual(4000);
  });
});

describe("retrieve and prompt", () => {
  const ix = indexOf(CATALOG);
  test("finds the entry by what the person calls it", () => {
    expect(retrieve(ix, "draw me an architecture diagram")[0]?.id).toBe("skill archify");
    expect(retrieve(ix, "how much is left on the account")[0]?.id).toBe("GET /api/panes/:id/account");
    expect(retrieve(ix, "zzzz qqqq")).toEqual([]);
  });

  test("shows the screen only of the one pane that is asking, and only when the message points at it", () => {
    expect(buildPrompt("yes, allow it", WORLD, ix)).toContain("SCREEN %1");
    expect(buildPrompt("draw a diagram", WORLD, ix)).not.toContain("SCREEN");
  });

  test("stays inside the budget however long the screen and the message are", () => {
    const big = { ...WORLD, panes: WORLD.panes.map((p) => ({ ...p, screen: "line\n".repeat(5000), prompt: "p".repeat(500) })) };
    expect(buildPrompt("yes " + "word ".repeat(2000), big, ix).length).toBeLessThanOrEqual(5200);
  });
});

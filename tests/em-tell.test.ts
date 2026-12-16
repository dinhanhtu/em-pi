import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import emTell from "../extensions/em-tell.ts";

const calls: { text: string; from?: string; send: boolean }[] = [];
let reply: Record<string, unknown> = { ok: true, kind: "none" };
const server = Bun.serve({
  port: 0,
  async fetch(req) {
    const body = (await req.json()) as { text: string; from?: string; send: boolean };
    calls.push(body);
    const out = body.send && reply.kind === "match" ? { ...reply, sent: true } : reply;
    return Response.json(out);
  },
});
const saved = { ...process.env };
beforeAll(() => {
  process.env.MOBILE_DASHBOARD_URL = `http://127.0.0.1:${server.port}`;
  process.env.MOBILE_DASHBOARD_TOKEN = "t";
  process.env.TMUX_PANE = "%9";
  delete process.env.EM_ROUTINE;
});
afterAll(() => {
  server.stop(true);
  process.env = saved;
});

type Handler = (e: { text: string; source: string }, ctx: unknown) => Promise<{ action: string }>;
const handler = (): Handler => {
  let h: Handler | undefined;
  emTell({ on: (_n: string, fn: Handler) => (h = fn) } as never);
  return h!;
};
const ui = (pick?: string) => {
  const notes: string[] = [];
  return { notes, ctx: { hasUI: true, ui: { notify: (m: string) => notes.push(m), select: async () => pick } } };
};
const typed = (text: string, source = "interactive") => ({ text, source });
const match = { ok: true, kind: "match", paneId: "%2", name: "raspberry-pi-3b", text: "run the tests", sent: false };

describe("em-tell", () => {
  test("a message that is not a command never reaches the dashboard", async () => {
    calls.length = 0;
    const { ctx } = ui();
    expect(await handler()(typed("fix the build"), ctx)).toEqual({ action: "continue" });
    expect(await handler()(typed("tell raspberry to x", "rpc"), ctx)).toEqual({ action: "continue" });
    expect(calls).toHaveLength(0);
  });

  test("a command sent at once is handled here and says where it went, naming this pane as the source", async () => {
    calls.length = 0;
    reply = { ...match, sent: true };
    const { ctx, notes } = ui();
    expect(await handler()(typed("tell raspberry to run the tests"), ctx)).toEqual({ action: "handled" });
    expect(notes).toEqual(["Sent to raspberry-pi-3b: run the tests"]);
    expect(calls).toEqual([{ text: "tell raspberry to run the tests", from: "%9", send: false }]);
  });

  test("with the switch off Forward sends it and Run here leaves it to this agent", async () => {
    reply = match;
    calls.length = 0;
    expect(await handler()(typed("tell raspberry to run the tests"), ui("Forward").ctx)).toEqual({ action: "handled" });
    expect(calls.map((c) => c.send)).toEqual([false, true]);
    calls.length = 0;
    expect(await handler()(typed("tell raspberry to run the tests"), ui("Run here").ctx)).toEqual({ action: "continue" });
    expect(await handler()(typed("tell raspberry to run the tests"), ui(undefined).ctx)).toEqual({ action: "handled" });
    expect(calls.map((c) => c.send)).toEqual([false, false]);
  });

  test("a name that fits two panes is not run here by guess", async () => {
    reply = { ok: true, kind: "ambiguous", names: ["a", "b"] };
    const { ctx, notes } = ui();
    expect(await handler()(typed("tell koufu to push"), ctx)).toEqual({ action: "handled" });
    expect(notes[0]).toContain("a or b");
  });

  test("with no dashboard the words go to the agent as typed", async () => {
    process.env.MOBILE_DASHBOARD_URL = "http://127.0.0.1:1";
    expect(await handler()(typed("tell raspberry to run the tests"), ui().ctx)).toEqual({ action: "continue" });
    process.env.MOBILE_DASHBOARD_URL = `http://127.0.0.1:${server.port}`;
  });
});

describe("the claude hook", () => {
  test("a forwarded prompt is blocked with where it went; a refused one leaves Claude a way to ask", async () => {
    const { hookOutput } = await import("../scripts/em-tell.ts");
    expect(JSON.parse(hookOutput("tell raspberry to x", { ...match, kind: "match", sent: true } as never))).toEqual({ decision: "block", reason: "Forwarded to raspberry-pi-3b: run the tests" });
    const ask = JSON.parse(hookOutput("tell raspberry to it's x", match as never));
    expect(ask.decision).toBeUndefined();
    expect(ask.hookSpecificOutput.additionalContext).toContain("--send 'tell raspberry to it'\\''s x'");
    expect(hookOutput("tell me why", { kind: "none" })).toBe("");
    expect(hookOutput("tell raspberry to x", null)).toBe("");
  });
});

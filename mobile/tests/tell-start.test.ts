import { describe, expect, test } from "bun:test";
import { resolveTell, type TellPane } from "../tell.ts";
import { startAndTell, type StartDeps } from "../tell-start.ts";

const projects: TellPane[] = [
  { paneId: "project:raspberry-pi-3b", name: "raspberry-pi-3b", folder: "raspberry-pi-3b" },
  { paneId: "project:docs", name: "docs", folder: "docs" },
];

describe("what may start a project", () => {
  test("only the whole folder name does: one word of a longer name would start the wrong thing", () => {
    expect(resolveTell("tell raspberry to run tests", projects, undefined, false)).toEqual({ kind: "none" });
    expect(resolveTell("tell raspberry pi 3b to run tests", projects, undefined, false)).toMatchObject({ kind: "match", pane: { name: "raspberry-pi-3b" }, text: "run tests" });
  });
});

const deps = (over: Partial<StartDeps>): StartDeps & { log: string[] } => {
  const log: string[] = [];
  return {
    log,
    open: async (p) => (log.push(`open ${p}`), { ok: true, paneId: "%9", session: "0", name: p } as never),
    launch: async (id) => void log.push(`launch ${id}`),
    ready: async () => true,
    send: async (id, text) => (log.push(`send ${id} ${text}`), { ok: true }),
    ...over,
  };
};

describe("startAndTell", () => {
  test("opens, launches, waits, then types the message", async () => {
    const d = deps({});
    expect(await startAndTell("docs", "write it", d)).toEqual({ ok: true, paneId: "%9", sent: true });
    expect(d.log).toEqual(["open docs", "launch %9", "send %9 write it"]);
  });

  test("an omp that never gets ready is left alone and nothing is typed", async () => {
    const d = deps({ ready: async () => false });
    const r = await startAndTell("docs", "write it", d);
    expect(r).toMatchObject({ ok: true, paneId: "%9", sent: false });
    expect(d.log.some((l) => l.startsWith("send"))).toBe(false);
  });

  test("a refused message is reported, not thrown away", async () => {
    const d = deps({ send: async () => ({ ok: false, status: 409, error: "The agent is asking" }) });
    expect(await startAndTell("docs", "x", d)).toEqual({ ok: true, paneId: "%9", sent: false, reason: "The agent is asking" });
  });

  test("a project that cannot open starts nothing", async () => {
    const d = deps({ open: async () => ({ ok: false, status: 404, error: "No such project." }) });
    expect(await startAndTell("nope", "x", d)).toEqual({ ok: false, status: 404, error: "No such project." });
    expect(d.log).toEqual([]);
  });
});

import { describe, expect, test } from "bun:test";
import type { PushPayload } from "../push.ts";
import { narrated, type NarrateDeps } from "../steward-notify.ts";

const finish: PushPayload = { title: "omp finished \u00b7 koufu", body: "$ ", paneId: "%1", tag: "finish-%1", kind: "finish" };
const facts = { ok: true as const, facts: { name: "koufu", agent: "omp", status: "idle" as const, forMs: 0, model: null, context: null, git: null, conversation: null, screen: "" } };

function setup(over: Partial<NarrateDeps> = {}) {
  const sent: PushPayload[] = [];
  const deliver = async (p: PushPayload) => (sent.push(p), 1);
  const deps: NarrateDeps = {
    settings: () => ({ on: true, model: "", focus: "" }),
    facts: async () => facts,
    start: () => ({ ok: true, id: "j" }),
    state: () => ({ id: "j", key: "%1", state: "done", text: "Koufu finished the login fix and tests pass.", model: null, at: 0 }),
    giveUpMs: 200,
    pollMs: 5,
    ...over,
  };
  return { sent, send: narrated(deliver, deps) };
}
const settle = () => new Promise((r) => setTimeout(r, 60));

describe("steward notifications", () => {
  test("a finish goes out with the steward's words as its body, and the caller is not held up", async () => {
    const { sent, send } = setup();
    expect(await send(finish)).toBe(0);
    await settle();
    expect(sent).toEqual([{ ...finish, body: "Koufu finished the login fix and tests pass." }]);
  });
  test("off: the push goes out untouched, at once", async () => {
    const { sent, send } = setup({ settings: () => ({ on: false, model: "", focus: "" }) });
    expect(await send(finish)).toBe(1);
    expect(sent).toEqual([finish]);
  });
  test("an approval is never held back for the model", async () => {
    const { sent, send } = setup();
    await send({ ...finish, approvalId: "a1", kind: "needs" });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).toBe("$ ");
  });
  test("a failed or slow model leaves the plain push, not silence", async () => {
    const failed = setup({ state: () => ({ id: "j", key: "%1", state: "failed", error: "x", model: null, at: 0 }) });
    await failed.send(finish);
    const slow = setup({ state: () => ({ id: "j", key: "%1", state: "working", model: null, at: 0 }), giveUpMs: 30 });
    await slow.send(finish);
    await new Promise((r) => setTimeout(r, 120));
    expect(failed.sent).toEqual([finish]);
    expect(slow.sent).toEqual([finish]);
  });
  test("the plain push goes out too when the pane cannot be read", async () => {
    const { sent, send } = setup({ facts: async () => ({ ok: false, status: 404, error: "gone" }) });
    await send(finish);
    await settle();
    expect(sent).toEqual([finish]);
  });
});

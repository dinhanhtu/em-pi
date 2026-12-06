import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { answerGate, answerGateText } from "../gate-answer.ts";
import { handleGates } from "../gate-routes.ts";
import { listGates } from "../gates.ts";
import { answeredText, textHint, textValid } from "../web/src/gateLogic.ts";
import type { GateItem } from "../web/src/types.ts";

const tmp = mkdtempSync(join(tmpdir(), "em-gate-text-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

let n = 0;
const make = (over: Record<string, unknown> = {}) => {
  const dir = join(tmp, `d${n++}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "ask.json"), JSON.stringify({
    v: 1, id: "ask", routine: "r", run: "k", step: "ask", title: "What next?", body: "", options: [], multi: false, min: 3, max: 10,
    input: "text", placeholder: "e.g. fix it", created: new Date().toISOString(), expires: null, status: "open", answer: null, future_field: "kept", ...over,
  }));
  return dir;
};

describe("answering by typing", () => {
  test("the text is trimmed and stored; fields the phone does not know are kept", () => {
    const dir = make();
    const r = answerGateText("ask", "  fix PKF-1  ", "phone", dir);
    expect(r).toMatchObject({ ok: true, gate: { status: "answered", answer: { selected: [], text: "fix PKF-1", by: "phone" } } });
    expect(JSON.parse(readFileSync(join(dir, "ask.json"), "utf8")).future_field).toBe("kept");
    expect(answerGateText("ask", "again", "phone", dir)).toMatchObject({ ok: false, status: 409 });
  });

  test("too short after trimming, or too long, is refused with the limit named", () => {
    const dir = make();
    expect(answerGateText("ask", " hi ", "phone", dir)).toMatchObject({ ok: false, status: 400, error: "type at least 3 characters" });
    expect(answerGateText("ask", "x".repeat(11), "phone", dir)).toMatchObject({ ok: false, status: 400, error: "at most 10 characters (11 typed)" });
    expect(listGates(dir)[0]!.status).toBe("open");
  });

  test("characters are counted as people see them, not as UTF-16 units", () => {
    const dir = make({ max: 4, min: 1 });
    expect(answerGateText("ask", "🙂🙂🙂🙂", "phone", dir).ok).toBe(true); // 4 characters, 8 UTF-16 units
  });

  test("a choice does not answer a text question, nor text a choice question", () => {
    expect(answerGate("ask", [], "phone", make())).toMatchObject({ ok: false, status: 400 });
    const choice = make({ input: undefined, options: [{ id: "ok", label: "OK" }], min: 1 });
    expect(answerGateText("ask", "hello", "phone", choice)).toMatchObject({ ok: false, status: 400, error: "this question is answered by choosing" });
  });

  test("the list tells the page it is a text question, with its limit and hint", () => {
    expect(listGates(make())[0]).toMatchObject({ input: "text", max: 10, placeholder: "e.g. fix it", options: [] });
  });
});

describe("POST /api/gates/:id/answer with text", () => {
  test("a string answers, anything else is a 400", async () => {
    process.env.EM_ROUTINES_STATE = join(tmp, "state");
    const dir = join(tmp, "state", "gates");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "ask.json"), readFileSync(join(make(), "ask.json")));
    process.env.EM_ROUTINE_TICK = "true";
    const send = (body: unknown) => handleGates(new Request("http://x/api/gates/ask/answer", { method: "POST", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: JSON.stringify(body) }), new URL("http://x/api/gates/ask/answer"), "t");
    expect((await send({ text: 5 }))!.status).toBe(400);
    expect((await send({}))!.status).toBe(400);
    expect((await send({ text: "do it" }))!.status).toBe(200);
  });
});

describe("the box in the Inbox", () => {
  const g = { id: "ask", routine: "r", run: "k", step: "ask", title: "t", body: "", options: [], multi: false, min: 3, max: 10, input: "text", created: "", expires: null, status: "open", answer: null } as GateItem;

  test("valid between min and max after trimming; the hint counts and names the minimum", () => {
    expect(textValid(g, "  ab ")).toBe(false);
    expect(textValid(g, "abc")).toBe(true);
    expect(textValid(g, "x".repeat(11))).toBe(false);
    expect(textHint(g, "abcd")).toBe("at least 3 characters · 4 of 10");
    expect(textHint({ ...g, min: 0, max: undefined }, "")).toBe("0 of 2000");
  });

  test("an answered question shows the start of what was typed", () => {
    expect(answeredText({ ...g, status: "answered", answer: { selected: [], text: "go", by: "phone", at: "" } })).toBe("go");
    expect(answeredText({ ...g, status: "answered", answer: { selected: [], text: "y".repeat(80), by: "phone", at: "" } })).toHaveLength(61);
    expect(answeredText({ ...g, status: "answered", answer: { selected: ["a", "b"], by: "phone", at: "" } })).toBe("a, b");
  });
});

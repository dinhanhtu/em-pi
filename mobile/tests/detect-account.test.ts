import { describe, expect, test } from "bun:test";
import { askPin, pinReplies, stillAnswers, type Io } from "../detect-account.ts";

const PINNED = (who: string) => `  Pinned ${who} to this session for Anthropic.`;

describe("pinReplies", () => {
  test("reads the account and provider from omp's answer, an email's dots included", () => {
    expect(pinReplies(`x\n${PINNED("leon+dept-3@vinova.sg (Vinova Ltd)")}\n> `)).toEqual([{ provider: "anthropic", account: "leon+dept-3@vinova.sg (Vinova Ltd)" }]);
  });
  test("the provider's full name as omp prints it still reads as Anthropic", () => {
    expect(pinReplies("Pinned a@x.io (Org) to this session for Anthropic (Claude Pro/Max).")).toEqual([{ provider: "anthropic", account: "a@x.io (Org)" }]);
  });
  test("an answer wrapped to a 40-column pane, as omp prints it, reads the same as one line", () => {
    const wrapped = [" Pinned leon+dept-3@vinova.sg (Vinova)", " to this session for Anthropic (Claude", " Pro/Max).", "                  59.8 tok/s"].join("\n");
    expect(pinReplies(wrapped)).toEqual([{ provider: "anthropic", account: "leon+dept-3@vinova.sg (Vinova)" }]);
    expect(pinReplies(" No stored OAuth accounts for\n amazon-bedrock. Current auth comes\n from env.")).toEqual([{ provider: "amazon-bedrock", account: null }]);
  });
  test("agent output that starts with the word does not swallow a later real answer", () => {
    expect(pinReplies(`Pinned versions are listed below.\n${PINNED("a@x.io")}`)).toEqual([{ provider: "anthropic", account: "a@x.io" }]);
  });
  test("a provider with no signed-in account, and several answers in the order they were given", () => {
    const screen = [PINNED("a@x.io"), "No stored OAuth accounts for OpenAI Codex. Use /login to add one.", 'No Anthropic account matches "active".'].join("\n");
    expect(pinReplies(screen)).toEqual([
      { provider: "anthropic", account: "a@x.io" },
      { provider: "openai codex", account: null },
      { provider: "anthropic", account: null },
    ]);
  });
  test("ordinary agent output is not an answer", () => {
    expect(pinReplies("I pinned the version.\nPinned dependencies are listed below.")).toEqual([]);
  });
});

describe("askPin", () => {
  const io = (screens: string[], sent = true): Io & { sends: number } => {
    let i = 0;
    const o = { sends: 0, capture: async () => screens[Math.min(i, screens.length - 1)]!, send: async () => (o.sends++, i++, sent), wait: async () => {}, now: () => 42 };
    return o;
  };

  test("returns the answer that appears after the command was sent", async () => {
    expect(await askPin(io(["> ", `> \n${PINNED("a@x.io")}`]))).toEqual({ ok: true, provider: "anthropic", account: "a@x.io", at: 42 });
  });
  test("an identical screen after the command is the answer: omp replaces its last status line when asked twice", async () => {
    const old = PINNED("a@x.io");
    expect(await askPin(io([old, old]))).toEqual({ ok: true, provider: "anthropic", account: "a@x.io", at: 42 });
  });
  test("no answer, then or before, is a timeout", async () => {
    expect(await askPin(io(["> ", "> "]))).toMatchObject({ ok: false, status: 504 });
  });
  const REFUSED = [" Cannot pin an account while the", " session is streaming."].join("\n");
  test("omp refusing the command while it streams is busy, not a timeout", async () => {
    expect(await askPin(io(["> ", `> \n${REFUSED}`]))).toMatchObject({ ok: false, status: 409 });
  });
  test("a refusal already in the scrollback is not a new refusal, so a silent screen still times out", async () => {
    expect(await askPin(io([REFUSED, REFUSED]))).toMatchObject({ ok: false, status: 504 });
  });
  test("a second refusal after an old one is busy again", async () => {
    expect(await askPin(io([REFUSED, `${REFUSED}\n${REFUSED}`]))).toMatchObject({ ok: false, status: 409 });
  });
  test("a real answer still wins when an old refusal is on the screen", async () => {
    expect(await askPin(io([REFUSED, `${REFUSED}\n${PINNED("a@x.io")}`]))).toMatchObject({ ok: true, account: "a@x.io" });
  });
  test("the same account pinned again is a new answer, because there are two of them now", async () => {
    const one = PINNED("a@x.io");
    expect(await askPin(io([one, `${one}\n${one}`]))).toMatchObject({ ok: true, account: "a@x.io" });
  });
  test("a different account answers even when the screen scrolled and the count did not change", async () => {
    expect(await askPin(io([PINNED("a@x.io"), PINNED("b@x.io")]))).toMatchObject({ ok: true, account: "b@x.io" });
  });
  test("a failed delivery is reported and nothing is waited for", async () => {
    const x = io(["> "], false);
    expect(await askPin(x)).toMatchObject({ ok: false, status: 502 });
    expect(x.sends).toBe(1);
  });
});

describe("stillAnswers", () => {
  const d = (provider: string) => ({ provider, account: "me@x.io", at: 1 });
  test("a model change to another provider retires the saved account", () => {
    expect(stillAnswers(d("anthropic"), "openai-codex")).toBe(false);
    expect(stillAnswers(d("OpenAI Codex"), "anthropic")).toBe(false);
  });
  test("the same provider spelled as omp prints it versus as its log does is still the account", () => {
    expect(stillAnswers(d("anthropic"), "anthropic")).toBe(true);
    expect(stillAnswers(d("OpenAI Codex"), "openai-codex")).toBe(true);
  });
  test("a log with no model change in view leaves the saved account alone", () => {
    expect(stillAnswers(d("anthropic"), null)).toBe(true);
  });
});

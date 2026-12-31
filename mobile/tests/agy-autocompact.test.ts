import { describe, expect, test } from "bun:test";
import {
  AGY_AUTOCOMPACT_COOLDOWN_MS,
  AgyAutocompactWatch,
  DEFAULT_AGY_AUTOCOMPACT_THRESHOLD,
  inspectAgyTail,
  loadAgyAutocompactConfig,
  shouldAutoCompactAgy,
  type AgyCandidate,
  type AgyTranscriptState,
} from "../agy-autocompact.ts";

const makePane = (overrides: Partial<AgyCandidate> = {}): AgyCandidate => ({
  paneId: "%42",
  cwd: "/tmp/proj",
  agent: "agy",
  status: "idle",
  context: { tokens: 500_000, window: 1_000_000, model: "gemini-2.5-pro", provider: null, last: { input: 500_000, output: 1_000, cache: 0 } },
  ...overrides,
});

const makeState = (overrides: Partial<AgyTranscriptState> = {}): AgyTranscriptState => ({
  key: "sess-1:1000:2000",
  userTurns: 3,
  justCompacted: false,
  ...overrides,
});

describe("loadAgyAutocompactConfig", () => {
  test("defaults to enabled at 40% matching em-autocompact.ts", () => {
    const cfg = loadAgyAutocompactConfig({});
    expect(cfg.enabled).toBe(true);
    expect(cfg.thresholdPercent).toBe(DEFAULT_AGY_AUTOCOMPACT_THRESHOLD);
  });

  test("honors EM_AUTOCOMPACT=0 and EM_AGY_AUTOCOMPACT=0 opt-outs", () => {
    expect(loadAgyAutocompactConfig({ EM_AUTOCOMPACT: "0" }).enabled).toBe(false);
    expect(loadAgyAutocompactConfig({ EM_AGY_AUTOCOMPACT: "0" }).enabled).toBe(false);
  });

  test("prefers EM_AGY_AUTOCOMPACT_THRESHOLD over EM_AUTOCOMPACT_THRESHOLD", () => {
    expect(loadAgyAutocompactConfig({ EM_AUTOCOMPACT_THRESHOLD: "55" }).thresholdPercent).toBe(55);
    expect(loadAgyAutocompactConfig({ EM_AUTOCOMPACT_THRESHOLD: "55", EM_AGY_AUTOCOMPACT_THRESHOLD: "65" }).thresholdPercent).toBe(65);
    expect(loadAgyAutocompactConfig({ EM_AGY_AUTOCOMPACT_THRESHOLD: "0" }).thresholdPercent).toBe(40);
  });
});

describe("inspectAgyTail", () => {
  test("counts USER_INPUT turns and detects trailing CHECKPOINT", () => {
    const tail = [
      JSON.stringify({ type: "USER_INPUT", content: "hi" }),
      JSON.stringify({ type: "PLANNER_RESPONSE", content: "hello" }),
      JSON.stringify({ type: "USER_INPUT", content: "next" }),
      JSON.stringify({ type: "CHECKPOINT" }),
    ].join("\n");
    expect(inspectAgyTail(tail)).toEqual({ userTurns: 2, justCompacted: true });
  });

  test("clears justCompacted once a new PLANNER_RESPONSE arrives after CHECKPOINT", () => {
    const tail = [
      JSON.stringify({ type: "USER_INPUT" }),
      JSON.stringify({ type: "CHECKPOINT" }),
      JSON.stringify({ type: "USER_INPUT" }),
      JSON.stringify({ type: "PLANNER_RESPONSE" }),
    ].join("\n");
    expect(inspectAgyTail(tail)).toEqual({ userTurns: 2, justCompacted: false });
  });
});

describe("shouldAutoCompactAgy", () => {
  const cfg = { enabled: true, thresholdPercent: 40, cooldownMs: AGY_AUTOCOMPACT_COOLDOWN_MS };

  test("fires only for idle agy panes at or above threshold with >=2 turns", () => {
    expect(shouldAutoCompactAgy(makePane(), makeState(), cfg, undefined, 10_000)).toBe(true);
    expect(shouldAutoCompactAgy(makePane({ agent: "omp" }), makeState(), cfg, undefined, 10_000)).toBe(false);
    expect(shouldAutoCompactAgy(makePane({ status: "working" }), makeState(), cfg, undefined, 10_000)).toBe(false);
    expect(shouldAutoCompactAgy(makePane({ status: "attention" }), makeState(), cfg, undefined, 10_000)).toBe(false);
    expect(shouldAutoCompactAgy(makePane({ context: { tokens: 390_000, window: 1_000_000, model: null, provider: null, last: { input: 390_000, output: 0, cache: 0 } } }), makeState(), cfg, undefined, 10_000)).toBe(false);
    expect(shouldAutoCompactAgy(makePane(), makeState({ userTurns: 1 }), cfg, undefined, 10_000)).toBe(false);
    expect(shouldAutoCompactAgy(makePane(), makeState({ justCompacted: true }), cfg, undefined, 10_000)).toBe(false);
  });

  test("skips same transcript key and respects cooldown", () => {
    const state = makeState();
    expect(shouldAutoCompactAgy(makePane(), state, cfg, { key: state.key, at: 0 }, AGY_AUTOCOMPACT_COOLDOWN_MS + 1000)).toBe(false);
    expect(shouldAutoCompactAgy(makePane(), makeState({ key: "sess-1:2000:3000" }), cfg, { key: state.key, at: 1000 }, 2000)).toBe(false);
    expect(shouldAutoCompactAgy(makePane(), makeState({ key: "sess-1:2000:3000" }), cfg, { key: state.key, at: 0 }, AGY_AUTOCOMPACT_COOLDOWN_MS + 1)).toBe(true);
  });
});

describe("AgyAutocompactWatch", () => {
  test("sends /compact once per key, logs it, and does not record failed sends", async () => {
    let now = 1_000_000;
    let state = makeState();
    let ok = false;
    const sent: string[] = [];
    const logged: string[] = [];
    const watch = new AgyAutocompactWatch(
      async () => [makePane()],
      () => state,
      async (id) => {
        sent.push(id);
        return ok ? { ok: true } : { ok: false, error: "busy" };
      },
      () => ({ enabled: true, thresholdPercent: 40, cooldownMs: AGY_AUTOCOMPACT_COOLDOWN_MS }),
      () => now,
      (id) => logged.push(id),
    );

    // Failed attempt is retried on the next check.
    expect(await watch.check()).toBe(0);
    expect(sent).toEqual(["%42"]);
    expect(logged).toEqual([]);

    ok = true;
    expect(await watch.check()).toBe(1);
    expect(sent).toEqual(["%42", "%42"]);
    expect(logged).toEqual(["%42"]);

    // Same transcript key never re-triggers even past cooldown.
    now += AGY_AUTOCOMPACT_COOLDOWN_MS + 10_000;
    expect(await watch.check()).toBe(0);

    // New transcript key triggers once cooldown has elapsed.
    state = makeState({ key: "sess-1:5000:6000" });
    expect(await watch.check()).toBe(1);
    expect(sent).toEqual(["%42", "%42", "%42"]);
  });
});

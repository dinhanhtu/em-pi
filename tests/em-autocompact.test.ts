import { describe, expect, test } from "bun:test";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { describeCompaction, hasCutPoint, MIN_USER_TURNS, resolveThreshold } from "../extensions/em-autocompact.ts";

const ENV_VAR = "EM_AUTOCOMPACT_TEST_THRESHOLD";

describe("resolveThreshold", () => {
  test("falls back to default when unset", () => {
    delete process.env[ENV_VAR];
    expect(resolveThreshold(ENV_VAR, 40)).toBe(40);
  });

  test("uses a valid override", () => {
    process.env[ENV_VAR] = "25";
    expect(resolveThreshold(ENV_VAR, 40)).toBe(25);
    delete process.env[ENV_VAR];
  });

  test("falls back to default on non-numeric input", () => {
    process.env[ENV_VAR] = "not-a-number";
    expect(resolveThreshold(ENV_VAR, 40)).toBe(40);
    delete process.env[ENV_VAR];
  });

  // Boundary cases: the compactor treats 0 or negative percent as
  // "always compact", and >100 is meaningless — both must fall back
  // rather than silently making the extension over-aggressive.
  test("falls back to default when zero or negative", () => {
    process.env[ENV_VAR] = "0";
    expect(resolveThreshold(ENV_VAR, 40)).toBe(40);
    process.env[ENV_VAR] = "-5";
    expect(resolveThreshold(ENV_VAR, 40)).toBe(40);
    delete process.env[ENV_VAR];
  });

  test("falls back to default when over 100", () => {
    process.env[ENV_VAR] = "150";
    expect(resolveThreshold(ENV_VAR, 40)).toBe(40);
    delete process.env[ENV_VAR];
  });

  test("accepts the boundary value 100", () => {
    process.env[ENV_VAR] = "100";
    expect(resolveThreshold(ENV_VAR, 40)).toBe(100);
    delete process.env[ENV_VAR];
  });
});

/** Minimal fake context exposing only what hasCutPoint reads. */
function fakeCtx(entries: Array<{ type: string; message?: { role: string } }>): ExtensionContext {
  return {
    sessionManager: { getBranch: () => entries },
  } as unknown as ExtensionContext;
}

describe("hasCutPoint", () => {
  test(`false with fewer than ${MIN_USER_TURNS} user turns`, () => {
    expect(hasCutPoint(fakeCtx([]))).toBe(false);
    expect(hasCutPoint(fakeCtx([{ type: "message", message: { role: "user" } }]))).toBe(false);
  });

  test(`true once ${MIN_USER_TURNS} user turns are present`, () => {
    const entries = Array.from({ length: MIN_USER_TURNS }, () => ({
      type: "message" as const,
      message: { role: "user" },
    }));
    expect(hasCutPoint(fakeCtx(entries))).toBe(true);
  });

  test("ignores non-user and non-message entries", () => {
    const entries = [
      { type: "message", message: { role: "assistant" } },
      { type: "tool_call" },
      { type: "message", message: { role: "user" } },
    ];
    expect(hasCutPoint(fakeCtx(entries))).toBe(false);
  });
});

describe("describeCompaction", () => {
  const base = { at: "2026-12-05T00:00:00Z", label: "Session", contextWindow: 200_000 };
  test("reports before and after as a share of the window", () => {
    expect(describeCompaction({ ...base, tokensBefore: 90_000, tokensAfter: 8_000 })).toBe(
      "Session compacted 45% → 4% of context (90000 → 8000 tokens)",
    );
  });
  test("an unknown after-size is shown as unknown, not as zero", () => {
    expect(describeCompaction({ ...base, tokensBefore: 90_000, tokensAfter: null })).toContain("→ ? of context");
  });
});

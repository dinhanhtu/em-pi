import { describe, expect, test } from "bun:test";
import { isModelName, modelMatches, modelProviders, providerOf } from "../web/src/modelLogic.ts";
import { isModelName as serverAccepts } from "../launch.ts";

const MODELS = [
  "alibaba-token-plan/qwen3.8-flash",
  "alibaba-token-plan/qwen4-max",
  "amazon-bedrock/qwen.qwen3-235b-a22b-2507-v1:0",
  "anthropic/claude-sonnet-5-5",
  "google/gemini-4-hydrogen-high",
  "opus",
];

describe("models the routine draft box offers", () => {
  test("a selector's provider is its slash prefix, and a bare name has none", () => {
    expect(providerOf("alibaba-token-plan/qwen4-max")).toBe("alibaba-token-plan");
    expect(providerOf("opus")).toBe("");
    expect(providerOf("/weird")).toBe("");
  });

  test("the typed text filters on the whole selector, so 'qwen' reaches both plans and 'max' the per-provider ones", () => {
    expect(modelMatches(MODELS, "qwen")).toEqual([
      "alibaba-token-plan/qwen3.8-flash",
      "alibaba-token-plan/qwen4-max",
      "amazon-bedrock/qwen.qwen3-235b-a22b-2507-v1:0",
    ]);
    expect(modelMatches(MODELS, "QWEN4")).toEqual(["alibaba-token-plan/qwen4-max"]);
    expect(modelMatches(MODELS, "")).toHaveLength(6);
    expect(modelMatches(MODELS, "", 2)).toEqual(MODELS.slice(0, 2));
    expect(modelMatches(MODELS, "no-such-model")).toEqual([]);
  });

  test("a typed model name passes only as one shell-safe word, and the phone's check agrees with the server's", () => {
    const names = ["opus", "anthropic/claude-sonnet-5-5", "model:x@y+z", "omp; id", "a b", "--model", "", "x`id`", "$(id)", "a".repeat(121)];
    expect(names.filter(isModelName)).toEqual(["opus", "anthropic/claude-sonnet-5-5", "model:x@y+z"]);
    for (const n of names) expect(isModelName(n)).toBe(serverAccepts(n));
  });

  test("chips lead with the Alibaba plan and Anthropic, then follow how many models a provider has", () => {
    expect(modelProviders(MODELS)).toEqual(["alibaba-token-plan", "anthropic", "amazon-bedrock", "google"]);
    expect(modelProviders(MODELS, 1)).toEqual(["alibaba-token-plan"]);
  });
});

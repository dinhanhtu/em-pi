import { describe, expect, test } from "bun:test";
import { otherAgents, quotaHit } from "../web/src/routineAgents.ts";

const opt = (value: string, choices = ["omp", "agy", "claude"]) => ({ key: "agent", label: "Agent", choices, default: "omp", value });

describe("a failed run that ran into the agent's quota", () => {
  test("the messages agents give for it are recognised, and an ordinary failure is not", () => {
    for (const m of ["step `report`: `sh` exited with 1: ndividual quota reached. Please upgrade your subscription", "429 Too Many Requests", "Claude usage limit reached", "You exceeded your current quota", "rate limit hit", "Your credit balance is too low"]) expect(quotaHit(m)).toBe(true);
    for (const m of ["step `scan`: auth: the login was refused (HTTP 401)", "tsc: 3 errors", "", null, undefined]) expect(quotaHit(m)).toBe(false);
  });

  test("the other agents are the routine's own choices without the one it used; none when it offers no agent choice", () => {
    expect(otherAgents([opt("omp")])).toEqual({ current: "omp", others: ["agy", "claude"] });
    expect(otherAgents([opt("claude")])?.others).toEqual(["omp", "agy"]);
    expect(otherAgents([opt("omp", ["omp"])])).toBeNull();
    expect(otherAgents([{ key: "model", label: "Model", choices: ["a", "b"], default: "a", value: "a" }])).toBeNull();
    expect(otherAgents(undefined)).toBeNull();
  });
});

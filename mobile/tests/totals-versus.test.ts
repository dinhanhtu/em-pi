import { expect, test } from "bun:test";
import { totalsVersus } from "../web/src/statsCompare.ts";
import type { AgentTotal } from "../web/src/types.ts";

const row = (source: AgentTotal["source"], cost: number | null, tokens: number, before: AgentTotal["before"], available = true): AgentTotal => ({ source, available, requests: 1, cost, tokens, asOf: null, before });

test("holds the agents' summed cost against the summed cost of the stretch before", () => {
  const agents = [row("omp", 6, 100, { cost: 4, tokens: 100 }), row("claude", 4, 100, { cost: 4, tokens: 100 })];
  expect(totalsVersus(agents, "7d")).toBe("Cost +25% vs the 7 days before");
});

test("an agent with no price adds nothing to either side of the cost, but its tokens count when no cost can be compared", () => {
  const agents = [row("agy", null, 150, { cost: null, tokens: 100 })];
  expect(totalsVersus(agents, "today")).toBe("Tokens +50% vs yesterday so far");
  const mixed = [row("omp", 5, 10, { cost: 4, tokens: 10 }), row("agy", null, 900, { cost: null, tokens: 1 })];
  expect(totalsVersus(mixed, "7d")).toBe("Cost +25% vs the 7 days before");
});

test("says nothing for all time, for an unavailable agent, or when the stretch before had nothing", () => {
  expect(totalsVersus([row("omp", 5, 10, null)], "all")).toBeNull();
  expect(totalsVersus([row("omp", 0, 0, undefined, false)], "7d")).toBeNull();
  expect(totalsVersus([row("omp", 5, 10, { cost: 0, tokens: 0 })], "7d")).toBeNull();
});

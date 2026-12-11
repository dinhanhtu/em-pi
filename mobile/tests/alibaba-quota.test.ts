import { describe, expect, test } from "bun:test";
import { parseAlibaba } from "../alibaba-quota.ts";
import { quotaPart } from "../web/src/logic.ts";

const payload = (amount: Record<string, unknown>, resetsAt = 1799683200000) => ({
  reports: [
    {
      provider: "alibaba-token-plan",
      limits: [{ id: "credits:monthly", label: "Monthly Credits", window: { id: "monthly", label: "Monthly Credits", resetsAt }, amount }],
      metadata: { source: "qwencloud-console", credentialId: 13 },
    },
  ],
});

describe("parseAlibaba", () => {
  test("turns the plan's percent used into one credits window", () => {
    const p = parseAlibaba(payload({ used: 0.149, usedFraction: 0.0014919043987, unit: "percent" }));
    expect(p?.provider.label).toBe("Alibaba");
    expect(p?.provider.windows).toEqual([{ key: "month", label: "Monthly Credits", remaining: 99.851, resetsAt: 1799683200 }]);
  });

  test("falls back to usedFraction when only it is given, and keeps the window label", () => {
    const p = parseAlibaba(payload({ usedFraction: 0.25 }));
    expect(p?.provider.windows[0]?.remaining).toBe(75);
  });

  test("no plan account, or a limit with no numbers, shows nothing", () => {
    expect(parseAlibaba({ reports: [{ provider: "anthropic", limits: [] }] })).toBeNull();
    expect(parseAlibaba(payload({}))).toBeNull();
    expect(parseAlibaba("nope")).toBeNull();
  });

  test("the strip writes the window's own label", () => {
    const now = 1_000_000_000_000;
    expect(quotaPart({ key: "month", label: "Monthly Credits", remaining: 99.851, resetsAt: null }, now)).toEqual({ key: "month", text: "Monthly Credits 100%", tone: "ok" });
  });
});
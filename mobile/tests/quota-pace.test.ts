import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { QuotaPaceTracker, mapPaneToProvider, weightedTokens } from "../quota-pace.ts";
import type { QuotaProvider, QuotaSnapshot } from "../quota.ts";

const PROVIDERS: QuotaProvider[] = [
  { id: "claude", label: "Claude", accountId: "acc-claude", windows: [{ key: "7d", remaining: 60, resetsAt: 2_000_000 }] },
  { id: "omp-0", label: "omp dept-1", accountId: "acc-omp1", email: "dev+dept-1@example.com", windows: [{ key: "5h", remaining: 80, resetsAt: 1_900_000 }] },
  { id: "agy", label: "agy", windows: [{ key: "5h", remaining: 90, resetsAt: 1_900_000 }] },
  { id: "alibaba", label: "Alibaba", windows: [{ key: "month", label: "credits", remaining: 70, resetsAt: 3_000_000 }] },
];

describe("quota-pace", () => {
  test("maps panes to providers and skips ambiguous unpublished omp panes", () => {
    expect(mapPaneToProvider({ agent: "claude" }, PROVIDERS)).toBe("claude");
    expect(mapPaneToProvider({ agent: "agy" }, PROVIDERS)).toBe("agy");
    expect(mapPaneToProvider({ agent: "omp", provider: "alibaba-token-plan" }, PROVIDERS)).toBe("alibaba");
    expect(mapPaneToProvider({ agent: "omp", active: { provider: "anthropic", accountId: "acc-omp1", email: "" } }, PROVIDERS)).toBe("omp-0");
    expect(mapPaneToProvider({ agent: "omp", active: { provider: "anthropic", accountId: "", email: "dev+dept-1@example.com" } }, PROVIDERS)).toBe("omp-0");
    // Ambiguous: two Anthropic accounts exist and omp published nothing.
    expect(mapPaneToProvider({ agent: "omp", provider: "anthropic", active: null }, PROVIDERS)).toBeNull();
    // Unambiguous: only one Anthropic account exists.
    const single = [PROVIDERS[0]!];
    expect(mapPaneToProvider({ agent: "omp", provider: "anthropic", active: null }, single)).toBe("claude");
  });

  test("weightedTokens uses in + 5*out + 0.1*cacheRead + 1.25*cacheWrite", () => {
    expect(weightedTokens({ input: 100, output: 20, cacheRead: 1000, cacheWrite: 80 })).toBe(100 + 100 + 100 + 100);
    // Fallback when cache breakdown is absent derives cache from tokens - input - output.
    expect(weightedTokens({ tokens: 1120, input: 100, output: 20 })).toBe(100 + 100 + 100);
  });

  test("cold-start falls back to window-elapsed avg before calibration", () => {
    const tracker = new QuotaPaceTracker(null);
    const nowMs = 1_800_000 * 1000;
    const snap: QuotaSnapshot = {
      fetchedAt: 1_800_000,
      providers: [{ id: "claude", label: "Claude", windows: [{ key: "5h", remaining: 60, resetsAt: 1_800_000 + 3 * 3600 }] }],
    };
    const out = tracker.attach(snap, nowMs);
    const pace = (out.providers[0]!.windows[0] as { pace?: { source: string; pctPerHour: number; etaHours: number | null; paceIndex: number | null } }).pace!;
    // 40% used over 2h elapsed = 20%/h, 60% remaining => 3h ETA, 3h to reset => 1.0x
    expect(pace.source).toBe("avg");
    expect(pace.pctPerHour).toBe(20);
    expect(pace.etaHours).toBe(3);
    expect(pace.paceIndex).toBe(1);
  });

  test("self-calibrates k_p per window, ignores negative deltas, prunes closed panes, and reports paneShares", () => {
    const dir = mkdtempSync(join(tmpdir(), "qp-"));
    const cacheFile = join(dir, "pace.json");
    try {
      const tracker = new QuotaPaceTracker(cacheFile);
      const t0 = 1_700_000 * 1000;
      const resets7d = 1_700_000 + 100 * 3600;
      const resets5h = 1_700_000 + 4 * 3600;
      const baseSnap = (fetchedAt: number, rem5h: number, rem7d: number): QuotaSnapshot => ({
        fetchedAt,
        providers: [{
          id: "claude",
          label: "Claude",
          accountId: "acc-claude",
          windows: [
            { key: "5h", remaining: rem5h, resetsAt: resets5h },
            { key: "7d", remaining: rem7d, resetsAt: resets7d },
          ],
        }],
      });

      // Seed baseline windows and two open Claude panes.
      tracker.attach(baseSnap(1_700_000, 90, 80), t0);
      tracker.record([
        { paneId: "%1", label: "alpha", agent: "claude", cost: 1.0 },
        { paneId: "%2", label: "beta", agent: "claude", cost: 1.0 },
      ], t0, PROVIDERS);

      // 5 minutes later: alpha spent $3, beta spent $1 (total dU = $4).
      const t1 = t0 + 5 * 60_000;
      tracker.record([
        { paneId: "%1", label: "alpha", agent: "claude", cost: 4.0, busy: true },
        { paneId: "%2", label: "beta", agent: "claude", cost: 2.0 },
      ], t1, PROVIDERS);

      // 5h drops 40% (90 -> 50 => k=10%/$, rate=480%/h) while 7d drops 4% (80 -> 76 => k=1%/$, rate=48%/h).
      const out = tracker.attach(baseSnap(1_700_300, 50, 76), t1);
      expect(tracker.kOf("claude", "5h")).toBeCloseTo(10, 3);
      expect(tracker.kOf("claude", "7d")).toBeCloseTo(1, 3);
      const pace5h = (out.providers[0]!.windows[0] as { pace?: { source: string; pctPerHour: number; etaHours: number | null; paneShares?: { label: string; pct: number }[] } }).pace!;
      const pace7d = (out.providers[0]!.windows[1] as { pace?: { source: string; pctPerHour: number; etaHours: number | null; paneShares?: { label: string; pct: number }[] } }).pace!;
      expect(out.providers[0]!.panes).toEqual({ open: 2, working: 1 });
      expect(pace5h.source).toBe("panes");
      expect(pace7d.source).toBe("panes");
      expect(pace5h.pctPerHour).toBeCloseTo(480, 1);
      expect(pace7d.pctPerHour).toBeCloseTo(48, 1);
      expect(pace5h.paneShares).toEqual([
        { label: "alpha", pct: 75 },
        { label: "beta", pct: 25 },
      ]);

      // Negative delta is ignored and closed pane %2 is pruned.
      const t2 = t1 + 60_000;
      tracker.record([{ paneId: "%1", label: "alpha", agent: "claude", cost: 0.5 }], t2, PROVIDERS);
      const out2 = tracker.attach(baseSnap(1_700_300, 50, 76), t2);
      const pace2 = (out2.providers[0]!.windows[0] as { pace?: { paneShares?: { label: string; pct: number }[] } }).pace!;
      expect(pace2.paneShares).toEqual([{ label: "alpha", pct: 100 }]);
      expect(out2.providers[0]!.panes).toEqual({ open: 1, working: 0 });
      // Reloaded tracker keeps both per-window k_p values.
      const reloaded = new QuotaPaceTracker(cacheFile);
      expect(reloaded.kOf("claude", "5h")).toBeCloseTo(10, 3);
      expect(reloaded.kOf("claude", "7d")).toBeCloseTo(1, 3);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("keeps cost and weightedTokens strictly separate for panes on the same provider", () => {
    const tracker = new QuotaPaceTracker(null);
    const t0 = 1_700_000 * 1000;
    const resetsAt = 1_700_000 + 10 * 3600;
    const snap = (fetchedAt: number, remaining: number): QuotaSnapshot => ({
      fetchedAt,
      providers: [{ id: "claude", label: "Claude", accountId: "acc-claude", windows: [{ key: "7d", remaining, resetsAt }] }],
    });

    tracker.attach(snap(1_700_000, 80), t0);
    // %1 reports cost (USD); %2 has cost: null so it uses weightedTokens.
    tracker.record([
      { paneId: "%1", label: "usd-pane", agent: "claude", cost: 1.0 },
      { paneId: "%2", label: "tok-pane", agent: "claude", cost: null, input: 1000, output: 1000 },
    ], t0, PROVIDERS);

    const t1 = t0 + 5 * 60_000;
    tracker.record([
      { paneId: "%1", label: "usd-pane", agent: "claude", cost: 3.0 }, // +$2
      { paneId: "%2", label: "tok-pane", agent: "claude", cost: null, input: 5000, output: 5000 }, // +24000 weighted tokens
    ], t1, PROVIDERS);

    // Drops 10% (80 -> 70): calibrated against dCost ($2) => k = 5 %/$, NOT dCost + dTokens.
    const out = tracker.attach(snap(1_700_300, 70), t1);
    expect(tracker.kOf("claude", "7d")).toBeCloseTo(5, 3);
    const pace = (out.providers[0]!.windows[0] as { pace?: { pctPerHour: number; paneShares?: { label: string; pct: number }[] } }).pace!;
    // Rate from cost pane only: $2 per 5 min = $24/h => 5 * 24 = 120 %/h.
    expect(pace.pctPerHour).toBeCloseTo(120, 1);
    expect(pace.paneShares).toEqual([{ label: "usd-pane", pct: 100 }]);
  });
});

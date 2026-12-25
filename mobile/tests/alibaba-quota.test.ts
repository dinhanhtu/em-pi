import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lastKnownAlibaba, parseAlibaba } from "../alibaba-quota.ts";
import { lowWindows } from "../quota-watch.ts";
import { quotaPart, quotaWorst } from "../web/src/logic.ts";

const payload = (amount: Record<string, unknown>, resetsAt = 1799683200000) => ({
  reports: [
    {
      provider: "alibaba-token-plan",
      limits: [{ id: "credits:monthly", label: "Monthly Credits", window: { id: "monthly", label: "Monthly Credits", resetsAt }, amount }],
      metadata: { source: "qwencloud-console", credentialId: 13 },
    },
  ],
});

describe("lastKnownAlibaba", () => {
  const NOW = 1_800_000_000_000;
  const dbWith = (rows: [number, number, number | null][]): { file: string; done: () => void } => {
    const dir = mkdtempSync(join(tmpdir(), "alibaba-"));
    const file = join(dir, "agent.db");
    const db = new Database(file);
    db.run("CREATE TABLE usage_history (id INTEGER PRIMARY KEY AUTOINCREMENT, recorded_at INTEGER, provider TEXT, label TEXT, used_fraction REAL, resets_at INTEGER)");
    for (const [at, used, resets] of rows) db.run("INSERT INTO usage_history (recorded_at, provider, label, used_fraction, resets_at) VALUES (?, 'alibaba-token-plan', 'Monthly Credits', ?, ?)", [at, used, resets]);
    db.run("INSERT INTO usage_history (recorded_at, provider, label, used_fraction, resets_at) VALUES (?, 'anthropic', '5h', 0.9, ?)", [NOW, NOW + 1000]);
    db.close();
    return { file, done: () => rmSync(dir, { recursive: true }) };
  };

  test("the newest reading omp recorded comes back marked with when it was read", () => {
    const { file, done } = dbWith([[NOW - 9000, 0.7, NOW + 1e9], [NOW - 5000, 0.75, NOW + 1e9]]);
    const p = lastKnownAlibaba(file, NOW);
    done();
    expect(p?.staleAt).toBe((NOW - 5000) / 1000);
    expect(p?.windows[0]).toMatchObject({ key: "month", label: "Monthly Credits", remaining: 25, resetsAt: Math.round((NOW + 1e9) / 1000) });
  });

  test("a reading from a month that has since reset shows nothing", () => {
    const { file, done } = dbWith([[NOW - 5000, 0.75, NOW - 1]]);
    const p = lastKnownAlibaba(file, NOW);
    done();
    expect(p).toBeNull();
  });

  test("no database, or no row for the plan, shows nothing", () => {
    expect(lastKnownAlibaba("/nonexistent/agent.db", NOW)).toBeNull();
    const { file, done } = dbWith([]);
    const p = lastKnownAlibaba(file, NOW);
    done();
    expect(p).toBeNull();
  });

  test("a stale reading never raises a low-quota alert", () => {
    const snap = { fetchedAt: 1, providers: [{ id: "alibaba", label: "Alibaba", staleAt: 1, windows: [{ key: "month" as const, remaining: 2, resetsAt: null }] }] };
    expect(lowWindows(snap, {}, 10).due).toEqual([]);
  });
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

  test("the collapsed line marks a last-known reading stale", () => {
    const rows = quotaWorst([{ id: "alibaba", label: "Alibaba", staleAt: 1, windows: [{ key: "month", label: "Monthly Credits", remaining: 26.4, resetsAt: null }] }]);
    expect(rows[0]?.text).toBe("26% stale");
  });

  test("the strip writes the window's own label", () => {
    const now = 1_000_000_000_000;
    expect(quotaPart({ key: "month", label: "Monthly Credits", remaining: 99.851, resetsAt: null }, now)).toEqual({ key: "month", text: "Monthly Credits 100%", tone: "ok" });
  });
});
// Live AI quota burn velocity and ETA derived from open panes' rolling 15-minute
// usage deltas, self-calibrated per window against fresh /api/quota drops. Zero subprocesses:
// sampled inside buildSnapshot() from totals already computed for the pane list.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { readActive, type Active } from "./pane-account.ts";
import type { QuotaProvider, QuotaSnapshot, QuotaWindow } from "./quota.ts";

export interface QuotaPace {
  pctPerHour: number;
  etaHours: number | null;
  paceIndex: number | null;
  source: "panes" | "avg";
  paneShares?: { label: string; pct: number }[];
}

export interface PanePaceSample {
  paneId: string;
  label: string;
  agent: string | null;
  provider?: string | null;
  active?: Active | null;
  /** The pane is mid-turn right now. */
  busy?: boolean;
  cost?: number | null;
  tokens?: number;
  input?: number;
  output?: number;
  cacheRead?: number;
  cacheWrite?: number;
}

type UnitKind = "cost" | "tokens";

interface SamplePoint {
  ts: number; // ms
  units: number;
}

interface PaneBuffer {
  label: string;
  unitKind: UnitKind;
  samples: SamplePoint[];
  agent: string | null;
  provider: string | null;
  active: Active | null;
  busy: boolean;
}

interface ProviderCal {
  k: number; // % per unit
  samples: number;
  unitKind: UnitKind;
}

interface WindowSeen {
  fetchedAt: number;
  resetsAt: number | null;
  remaining: number;
  cumCost: number;
  cumTokens: number;
}

interface PersistedState {
  calibration: Record<string, ProviderCal>;
  lastWindows: Record<string, WindowSeen>;
}

const WINDOW_MS = 15 * 60_000;
const MIN_SPAN_MS = 15_000;
const EMA_ALPHA = 0.35;
const MIN_DQ = 0.05;
const OUTLIER_LO = 0.25;
const OUTLIER_HI = 4.0;
const DEFAULT_CACHE = process.env.MOBILE_QUOTA_PACE_CACHE ?? join(homedir(), ".cache", "em-pi-quota-pace.json");

const WINDOW_HOURS: Record<QuotaWindow["key"], number> = {
  "5h": 5,
  "7d": 168,
  month: 720,
};

const round2 = (n: number): number => Math.round(n * 100) / 100;
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** Weighted-token fallback when a cost figure is unavailable: in + 5*out + 0.1*cacheRead + 1.25*cacheWrite. */
export function weightedTokens(s: {
  tokens?: number;
  input?: number;
  output?: number;
  cacheRead?: number;
  cacheWrite?: number;
}): number {
  const input = num(s.input);
  const output = num(s.output);
  const hasCacheBreakdown = s.cacheRead !== undefined || s.cacheWrite !== undefined;
  const cacheRead = hasCacheBreakdown ? num(s.cacheRead) : Math.max(0, num(s.tokens) - input - output);
  const cacheWrite = hasCacheBreakdown ? num(s.cacheWrite) : 0;
  return input + 5 * output + 0.1 * cacheRead + 1.25 * cacheWrite;
}

function unitsOf(s: PanePaceSample): { kind: UnitKind; units: number } {
  if (s.agent === "agy") return { kind: "tokens", units: Math.max(0, num(s.tokens)) };
  if (typeof s.cost === "number" && Number.isFinite(s.cost) && s.cost >= 0) {
    return { kind: "cost", units: s.cost };
  }
  return { kind: "tokens", units: Math.max(0, weightedTokens(s)) };
}

/**
 * Maps an open pane sample to a quota provider id in `providers`, or null when unmapped / ambiguous.
 * - claude -> "claude"
 * - agy -> "agy"
 * - omp + alibaba-token-plan -> "alibaba"
 * - omp + anthropic -> match claude / omp-* by accountId or email; skip ambiguous unpublished omp panes.
 */
export function mapPaneToProvider(s: Pick<PanePaceSample, "agent" | "provider" | "active">, providers: readonly QuotaProvider[]): string | null {
  if (s.agent === "claude") return providers.some((p) => p.id === "claude") ? "claude" : null;
  if (s.agent === "agy") return providers.some((p) => p.id === "agy") ? "agy" : null;
  if (s.agent !== "omp") return null;

  const prov = s.active?.provider || s.provider || null;
  if (prov === "alibaba-token-plan") return providers.some((p) => p.id === "alibaba") ? "alibaba" : null;
  if (prov !== "anthropic") return null;

  const pool = providers.filter((p) => p.id === "claude" || p.id.startsWith("omp-"));
  if (pool.length === 0) return null;
  const acctId = s.active?.accountId?.trim().toLowerCase() ?? "";
  const email = s.active?.email?.trim().toLowerCase() ?? "";
  if (acctId) {
    const hit = pool.find((p) => p.accountId && p.accountId.toLowerCase() === acctId);
    if (hit) return hit.id;
  }
  if (email) {
    const hit = pool.find((p) => p.email && p.email.toLowerCase() === email);
    if (hit) return hit.id;
  }
  // Unpublished omp pane is skipped when multiple Anthropic accounts exist (ambiguous).
  return !s.active && pool.length === 1 ? pool[0]!.id : null;
}

function bufferRate(buf: PaneBuffer, now: number): { ratePerHour: number; delta: number } {
  const cutoff = now - WINDOW_MS;
  const pts = buf.samples.filter((pt) => pt.ts >= cutoff);
  if (pts.length < 2) return { ratePerHour: 0, delta: 0 };
  let delta = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = pts[i]!.units - pts[i - 1]!.units;
    if (d > 0) delta += d;
  }
  const spanMs = pts[pts.length - 1]!.ts - pts[0]!.ts;
  if (spanMs < MIN_SPAN_MS || delta <= 0) return { ratePerHour: 0, delta: 0 };
  return { ratePerHour: (delta / spanMs) * 3_600_000, delta };
}

function windowKey(providerId: string, wKey: QuotaWindow["key"]): string {
  return `${providerId}:${wKey}`;
}

function unitKey(providerId: string, kind: UnitKind): string {
  return `${providerId}:${kind}`;
}

export class QuotaPaceTracker {
  private readonly buffers = new Map<string, PaneBuffer>();
  private readonly cumUnits = new Map<string, number>();
  private calibration = new Map<string, ProviderCal>();
  private lastWindows = new Map<string, WindowSeen>();
  private readonly cacheFile: string | null;

  constructor(cacheFile: string | null = DEFAULT_CACHE) {
    this.cacheFile = cacheFile;
    this.load();
  }

  private load(): void {
    if (!this.cacheFile) return;
    try {
      const raw = JSON.parse(readFileSync(this.cacheFile, "utf8")) as Partial<PersistedState>;
      if (raw.calibration && typeof raw.calibration === "object") {
        for (const [k, v] of Object.entries(raw.calibration)) {
          // Only load per-window entries that declare their unitKind; old provider-level entries reset cleanly.
          if (k.includes(":") && v && typeof v.k === "number" && Number.isFinite(v.k) && v.k > 0 && (v.unitKind === "cost" || v.unitKind === "tokens")) {
            this.calibration.set(k, {
              k: v.k,
              samples: typeof v.samples === "number" ? v.samples : 1,
              unitKind: v.unitKind,
            });
          }
        }
      }
      if (raw.lastWindows && typeof raw.lastWindows === "object") {
        for (const [k, v] of Object.entries(raw.lastWindows)) {
          if (v && typeof v.fetchedAt === "number" && typeof v.remaining === "number") {
            this.lastWindows.set(k, {
              fetchedAt: v.fetchedAt,
              resetsAt: typeof v.resetsAt === "number" ? v.resetsAt : null,
              remaining: v.remaining,
              cumCost: typeof v.cumCost === "number" ? v.cumCost : 0,
              cumTokens: typeof v.cumTokens === "number" ? v.cumTokens : 0,
            });
          }
        }
      }
    } catch {
      // missing or unreadable cache starts fresh
    }
  }

  private save(): void {
    if (!this.cacheFile) return;
    try {
      mkdirSync(dirname(this.cacheFile), { recursive: true });
      const data: PersistedState = {
        calibration: Object.fromEntries(this.calibration),
        lastWindows: Object.fromEntries(this.lastWindows),
      };
      writeFileSync(this.cacheFile, JSON.stringify(data), { mode: 0o600 });
    } catch {
      // persistence failure must not break snapshot/quota responses
    }
  }

  /** Records a sample for each currently open pane and prunes closed ones. */
  record(samples: readonly PanePaceSample[], now = Date.now(), knownProviders: readonly QuotaProvider[] = []): void {
    const alive = new Set<string>();
    const cutoff = now - WINDOW_MS;
    for (const s of samples) {
      if (!s.agent) continue;
      alive.add(s.paneId);
      const { kind, units } = unitsOf(s);
      let buf = this.buffers.get(s.paneId);
      if (!buf || buf.unitKind !== kind) {
        buf = {
          label: s.label,
          unitKind: kind,
          samples: [{ ts: now, units }],
          agent: s.agent,
          provider: s.provider ?? null,
          active: s.active ?? null,
          busy: s.busy === true,
        };
        this.buffers.set(s.paneId, buf);
        continue;
      }
      const prev = buf.samples[buf.samples.length - 1]!;
      const delta = units - prev.units;
      buf.label = s.label;
      buf.agent = s.agent;
      buf.provider = s.provider ?? buf.provider;
      buf.active = s.active ?? buf.active;
      buf.busy = s.busy === true;
      buf.samples.push({ ts: now, units });
      while (buf.samples.length > 0 && buf.samples[0]!.ts < cutoff) buf.samples.shift();
      // Ignore negative deltas (session restart / compaction reset). Keep cost and tokens strictly separate.
      if (delta > 0 && knownProviders.length > 0) {
        const pid = mapPaneToProvider(buf, knownProviders);
        if (pid) {
          const uk = unitKey(pid, buf.unitKind);
          this.cumUnits.set(uk, (this.cumUnits.get(uk) ?? 0) + delta);
        }
      }
    }
    for (const id of this.buffers.keys()) {
      if (!alive.has(id)) this.buffers.delete(id);
    }
  }

  /**
   * Calibrates `k_{p,w}` (%/unit) per window from fresh quota drops in the same reset window,
   * never mixing cost (USD) and token deltas, and returns a copy of `snap` with optional `pace`.
   */
  attach(snap: QuotaSnapshot, now = Date.now()): QuotaSnapshot {
    if (!snap.providers.length) return snap;
    let dirty = false;
    const fetchedAt = snap.fetchedAt;
    const nowSec = now / 1000;

    // 1. Self-calibrate k_{p,w} when a fresh reading drops inside the same reset window.
    if (fetchedAt !== null) {
      for (const p of snap.providers) {
        if (p.staleAt !== undefined) continue;
        const cumCost = this.cumUnits.get(unitKey(p.id, "cost")) ?? 0;
        const cumTokens = this.cumUnits.get(unitKey(p.id, "tokens")) ?? 0;
        for (const w of p.windows) {
          const wk = windowKey(p.id, w.key);
          const prev = this.lastWindows.get(wk);
          if (prev && fetchedAt > prev.fetchedAt) {
            const sameWindow = prev.resetsAt !== null && w.resetsAt !== null && Math.abs(prev.resetsAt - w.resetsAt) < 120;
            const dQ = prev.remaining - w.remaining;
            const dCost = cumCost - prev.cumCost;
            const dTokens = cumTokens - prev.cumTokens;
            // Never mix cost and token deltas: pick one consistent unitKind for this window's calibration.
            const cal = this.calibration.get(wk);
            let chosenKind: UnitKind | null = null;
            let dU = 0;
            if (cal) {
              const matched = cal.unitKind === "cost" ? dCost : dTokens;
              if (matched > 0) {
                chosenKind = cal.unitKind;
                dU = matched;
              }
            } else if (dCost > 0) {
              chosenKind = "cost";
              dU = dCost;
            } else if (dTokens > 0) {
              chosenKind = "tokens";
              dU = dTokens;
            }
            if (sameWindow && dQ >= MIN_DQ && chosenKind && dU > 0) {
              const rawK = dQ / dU;
              if (Number.isFinite(rawK) && rawK > 0) {
                if (!cal) {
                  this.calibration.set(wk, { k: rawK, samples: 1, unitKind: chosenKind });
                } else {
                  const clamped = Math.min(cal.k * OUTLIER_HI, Math.max(cal.k * OUTLIER_LO, rawK));
                  this.calibration.set(wk, {
                    k: EMA_ALPHA * clamped + (1 - EMA_ALPHA) * cal.k,
                    samples: cal.samples + 1,
                    unitKind: cal.unitKind,
                  });
                }
                dirty = true;
              }
            }
            this.lastWindows.set(wk, { fetchedAt, resetsAt: w.resetsAt, remaining: w.remaining, cumCost, cumTokens });
            dirty = true;
          } else if (!prev) {
            this.lastWindows.set(wk, { fetchedAt, resetsAt: w.resetsAt, remaining: w.remaining, cumCost, cumTokens });
            dirty = true;
          }
        }
      }
      if (dirty) this.save();
    }

    // 2. Group active pane rates strictly by (providerId, unitKind).
    const byProviderUnit = new Map<string, { totalRate: number; shares: { label: string; rate: number }[] }>();
    const paneCounts = new Map<string, { open: number; working: number }>();
    for (const buf of this.buffers.values()) {
      const pid = mapPaneToProvider(buf, snap.providers);
      if (!pid) continue;
      const { ratePerHour } = bufferRate(buf, now);
      const count = paneCounts.get(pid) ?? { open: 0, working: 0 };
      count.open++;
      if (buf.busy) count.working++;
      paneCounts.set(pid, count);
      if (ratePerHour <= 0) continue;
      const key = unitKey(pid, buf.unitKind);
      let grp = byProviderUnit.get(key);
      if (!grp) {
        grp = { totalRate: 0, shares: [] };
        byProviderUnit.set(key, grp);
      }
      grp.totalRate += ratePerHour;
      grp.shares.push({ label: buf.label, rate: ratePerHour });
    }

    const sharesOf = (grp: { totalRate: number; shares: { label: string; rate: number }[] } | undefined) =>
      grp && grp.totalRate > 0
        ? grp.shares
            .map((s) => ({ label: s.label, pct: Math.round((s.rate / grp.totalRate) * 100) }))
            .filter((s) => s.pct > 0)
            .sort((a, b) => b.pct - a.pct)
            .slice(0, 5)
        : undefined;

    // 3. Compute pace per window (panes when that window is calibrated, else window-elapsed avg fallback).
    const providers = snap.providers.map((p) => {
      const costGrp = byProviderUnit.get(unitKey(p.id, "cost"));
      const tokenGrp = byProviderUnit.get(unitKey(p.id, "tokens"));

      const windows = p.windows.map((w) => {
        const wk = windowKey(p.id, w.key);
        const cal = this.calibration.get(wk);
        const hoursToReset = w.resetsAt !== null ? Math.max(0, (w.resetsAt - nowSec) / 3600) : null;
        if (cal && cal.k > 0) {
          const grp = cal.unitKind === "cost" ? costGrp : tokenGrp;
          const paneShares = sharesOf(grp);
          const pctPerHour = grp ? cal.k * grp.totalRate : 0;
          const etaHours = pctPerHour > 0 ? w.remaining / pctPerHour : null;
          const paceIndex = etaHours !== null && etaHours > 0 && hoursToReset !== null ? hoursToReset / etaHours : null;
          const pace: QuotaPace = {
            pctPerHour: round2(pctPerHour),
            etaHours: etaHours !== null ? round2(etaHours) : null,
            paceIndex: paceIndex !== null ? round2(paceIndex) : null,
            source: "panes",
            ...(paneShares?.length ? { paneShares } : {}),
          };
          return { ...w, pace };
        }
        // Cold-start fallback before calibration: window-elapsed average.
        const paneShares = sharesOf(costGrp ?? tokenGrp);
        const used = 100 - w.remaining;
        const durationH = WINDOW_HOURS[w.key];
        const elapsedH = hoursToReset !== null ? Math.max(0.05, durationH - hoursToReset) : null;
        if (elapsedH !== null && used > 0) {
          const pctPerHour = used / elapsedH;
          const etaHours = pctPerHour > 0 ? w.remaining / pctPerHour : null;
          const paceIndex = etaHours !== null && etaHours > 0 && hoursToReset !== null ? hoursToReset / etaHours : null;
          const pace: QuotaPace = {
            pctPerHour: round2(pctPerHour),
            etaHours: etaHours !== null ? round2(etaHours) : null,
            paceIndex: paceIndex !== null ? round2(paceIndex) : null,
            source: "avg",
            ...(paneShares?.length ? { paneShares } : {}),
          };
          return { ...w, pace };
        }
        return w;
      });
      const panes = paneCounts.get(p.id);
      return { ...p, ...(panes ? { panes } : {}), windows };
    });

    return { ...snap, providers };
  }

  /** Exposed for tests to inspect per-window accumulated calibration factor. */
  kOf(providerId: string, wKey: QuotaWindow["key"]): number | null {
    return this.calibration.get(windowKey(providerId, wKey))?.k ?? null;
  }
}

let shared: QuotaPaceTracker | null = null;
export const quotaPace = (): QuotaPaceTracker => (shared ??= new QuotaPaceTracker());

/** Helper to read omp's active account JSON file without any subprocesses. */
export const activeForPane = (agent: string | null, paneId: string): Active | null => (agent === "omp" ? readActive(paneId) : null);

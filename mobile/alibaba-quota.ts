// Alibaba Cloud's Token Plan (Qwen Cloud) sells monthly credits, not 5h/7d windows, so it is not in the
// status-bar quota cache. omp already reads it from the Qwen Cloud console; this asks `omp usage --json`,
// keeps the answer for five minutes, and hands the strip one "month" window. omp holds the credential.

import { Database } from "bun:sqlite";
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";
import type { QuotaProvider } from "./quota.ts";

const CACHE = () => process.env.EM_PI_ALIBABA_QUOTA ?? join(CONFIG_DIR, "alibaba-quota.json");
const OMP_DB = () => process.env.EM_PI_OMP_AUTH_DB ?? join(homedir(), ".omp", "agent", "agent.db");

/** Re-asking costs an `omp usage` run (a couple of seconds), and the plan moves by fractions of a percent a day. */
export const ALIBABA_TTL_MS = 5 * 60_000;
const RUN_MS = 20_000;

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** The plan's one window from `omp usage --json -p alibaba-token-plan`, or null when that account reports none. */
export function parseAlibaba(payload: unknown): { label: string; provider: QuotaProvider } | null {
  const reports = obj(payload)?.reports;
  if (!Array.isArray(reports)) return null;
  const report = reports.map(obj).find((r) => r?.provider === "alibaba-token-plan");
  const limits = Array.isArray(report?.limits) ? report.limits.map(obj).filter((l): l is Raw => l !== null) : [];
  for (const limit of limits) {
    const amount = obj(limit.amount);
    const usedPct = num(amount?.used);
    const leftFraction = num(amount?.usedFraction) === null ? null : 1 - num(amount!.usedFraction)!;
    const remaining = usedPct !== null ? 100 - usedPct : leftFraction !== null ? leftFraction * 100 : null;
    if (remaining === null) continue;
    const window = obj(limit.window);
    const resetsMs = num(window?.resetsAt);
    const label = (typeof window?.label === "string" && window.label) || (typeof limit.label === "string" && limit.label) || "credits";
    return { label, provider: planProvider(label, remaining, resetsMs) };
  }
  return null;
}

function planProvider(label: string, remaining: number, resetsMs: number | null, staleAtMs?: number): QuotaProvider {
  return {
    id: "alibaba",
    label: "Alibaba",
    ...(staleAtMs === undefined ? {} : { staleAt: Math.round(staleAtMs / 1000) }),
    windows: [{ key: "month", label, remaining: Math.min(100, Math.max(0, remaining)), resetsAt: resetsMs === null ? null : Math.round(resetsMs / 1000) }],
  };
}

/**
 * omp writes every good reading of the plan into its auth database. When the console cannot be read now (the stored
 * cookie expired), the newest such row is the last number known; it is shown marked stale, and dropped once its
 * billing window has reset because the number then describes a month that is over.
 */
export function lastKnownAlibaba(file = OMP_DB(), now = Date.now()): QuotaProvider | null {
  let db: Database | null = null;
  try {
    db = new Database(file, { readonly: true });
    const row = db
      .query("SELECT recorded_at, label, used_fraction, resets_at FROM usage_history WHERE provider = 'alibaba-token-plan' AND used_fraction IS NOT NULL ORDER BY id DESC LIMIT 1")
      .get() as { recorded_at: number; label: string; used_fraction: number; resets_at: number | null } | null;
    if (!row || (row.resets_at !== null && row.resets_at <= now)) return null;
    return planProvider(row.label || "credits", (1 - row.used_fraction) * 100, row.resets_at, row.recorded_at);
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

export interface AlibabaRead {
  at: number;
  provider: QuotaProvider | null;
}

/** The last answer, or null when it has never been asked. */
export function readAlibaba(file = CACHE(), now = Date.now()): AlibabaRead | null {
  try {
    const o = obj(JSON.parse(readFileSync(file, "utf8")));
    const at = num(o?.at);
    if (at === null) return null;
    const p = obj(o?.provider);
    const w = Array.isArray(p?.windows) ? obj(p.windows[0]) : null;
    const remaining = num(w?.remaining);
    if (!w || remaining === null) return { at, provider: null };
    const staleAt = num(p!.staleAt);
    return {
      at,
      provider: {
        id: String(p!.id),
        label: String(p!.label),
        ...(staleAt === null ? {} : { staleAt }),
        windows: [{ key: "month", label: typeof w.label === "string" ? w.label : "credits", remaining, resetsAt: num(w.resetsAt) }],
      },
    };
  } catch {
    return null;
  }
}

let inflight: Promise<AlibabaRead | null> | null = null;

/** Asks `omp usage` once at a time, then keeps the answer; a failure keeps the last one. */
export function refreshAlibaba(now = Date.now()): Promise<AlibabaRead | null> {
  if (inflight) return inflight;
  const last = readAlibaba(CACHE(), now);
  inflight = (async () => {
    try {
      const proc = Bun.spawn(["omp", "usage", "--json", "-p", "alibaba-token-plan"], { stdout: "pipe", stderr: "ignore", stdin: "ignore" });
      const timer = setTimeout(() => proc.kill(), RUN_MS);
      const [out, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]).finally(() => clearTimeout(timer));
      if (code === 0) {
        const parsed = parseAlibaba(JSON.parse(out));
        const next = { at: Date.now(), provider: parsed?.provider ?? lastKnownAlibaba() };
        try {
          writeFileSync(CACHE(), JSON.stringify(next), { mode: 0o600 });
        } catch {
          // an unwritable cache only costs another ask
        }
        return next;
      }
    } catch {
      // omp missing, or its answer unreadable: the last numbers stand
    }
    return last;
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

/** The plan's provider, asking first when the answer is older than five minutes or absent; waits up to `waitMs` for it. */
export async function alibabaQuota(now = Date.now(), waitMs = 4000): Promise<QuotaProvider | null> {
  const read = readAlibaba(CACHE(), now);
  if (read && now - read.at <= ALIBABA_TTL_MS) return read.provider;
  const p = refreshAlibaba(now);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const answer = await Promise.race([p, new Promise<null>((r) => (timer = setTimeout(() => r(null), waitMs)))]);
  clearTimeout(timer);
  return answer ? answer.provider : (read?.provider ?? null);
}
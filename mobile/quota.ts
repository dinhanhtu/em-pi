// AI quota (5h / 7d remaining) for agy, Claude and omp accounts. Read-only view of the
// cache the tmux status bar keeps fresh (ai-quota-status.py), so this server never
// holds provider credentials or calls provider APIs itself.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export interface QuotaWindow {
  /** "month" is the Alibaba Token Plan's credits; `label` then names the window ("credits"). */
  key: "5h" | "7d" | "month";
  label?: string;
  remaining: number; // percent left, 0-100
  resetsAt: number | null; // unix seconds
}

export interface QuotaProvider {
  id: string;
  label: string;
  accountId?: string; // the provider account these numbers are for, when the cache says
  email?: string; // who it belongs to, for the omp accounts (the cache has none for Claude)
  staleAt?: number; // unix seconds the numbers were read, set only when they are the last known and not a current reading
  /** Open panes drawing on this provider's quota, and how many of them spent some in the last 15 minutes. Set by the pace tracker, absent when no pane uses it. */
  panes?: { open: number; active: number };
  windows: QuotaWindow[];
}

export interface QuotaSnapshot {
  fetchedAt: number | null; // unix seconds
  providers: QuotaProvider[];
}

export const QUOTA_CACHE = process.env.MOBILE_QUOTA_CACHE ?? join(homedir(), ".cache", "tmux-ai-quota.json");

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : null);

function windowOf(key: QuotaWindow["key"], v: unknown): QuotaWindow | null {
  const o = obj(v);
  if (!o || typeof o.remaining !== "number" || !Number.isFinite(o.remaining)) return null;
  return { key, remaining: Math.min(100, Math.max(0, o.remaining)), resetsAt: typeof o.resets_at === "number" ? o.resets_at : null };
}

function provider(id: string, label: string, five: unknown, seven: unknown, accountId?: unknown, email?: unknown): QuotaProvider | null {
  const windows = [windowOf("5h", five), windowOf("7d", seven)].filter((w): w is QuotaWindow => w !== null);
  return windows.length ? { id, label, ...(typeof accountId === "string" && accountId ? { accountId } : {}), ...(typeof email === "string" && email ? { email } : {}), windows } : null;
}

// "leon+dept-3@vinova.sg" -> "dept-3": the part after "+" tells accounts of one owner apart.
const accountTag = (email: string): string => {
  const local = email.split("@")[0]!;
  return local.includes("+") ? local.slice(local.indexOf("+") + 1) : local;
};

export function parseQuota(raw: unknown): QuotaSnapshot {
  const root = obj(raw) ?? {};
  const agy = obj(root.agy);
  const claude = obj(root.claude);
  const omp = Array.isArray(root.omp_extra) ? root.omp_extra : [];
  const providers = [
    provider("claude", "Claude", claude?.five_hour, claude?.seven_day, claude?.account_id),
    provider("agy", "agy", agy?.five_hour, agy?.seven_day),
    provider("agy-3p", "agy 3p", agy?.tp_five_hour, agy?.tp_seven_day),
    ...omp.map((entry, i) => {
      const o = obj(entry);
      const who = typeof o?.email === "string" && o.email ? accountTag(o.email) : `#${i + 1}`;
      return provider(`omp-${i}`, `omp ${who}`, o?.five_hour, o?.seven_day, o?.account_id, o?.email);
    }),
  ].filter((p): p is QuotaProvider => p !== null);
  return { fetchedAt: typeof root.fetched_at === "number" ? root.fetched_at : null, providers };
}

export function readQuota(file = QUOTA_CACHE): QuotaSnapshot {
  try {
    return parseQuota(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    return { fetchedAt: null, providers: [] };
  }
}

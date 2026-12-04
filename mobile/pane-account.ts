// Which account an agent pane is using and what is left on it. omp pins an account to each session (`/session pin`) and
// its tmux-account extension writes the one in use to ~/.cache/omp-active/<pane>.json; Claude Code and agy use the one
// account the quota cache knows. The numbers are the quota cache's, so nothing here holds a credential.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { QuotaSnapshot, QuotaWindow } from "./quota.ts";

export interface Active {
  provider: string;
  accountId: string;
  email: string;
}

export interface PaneAccount {
  agent: string;
  provider: string | null; // omp only: where its model comes from
  account: string | null; // who is signed in, when known
  windows: QuotaWindow[];
  fetchedAt: number | null;
  note?: string;
}

export const activeDir = (env: Record<string, string | undefined> = process.env): string =>
  env.MOBILE_OMP_ACTIVE_DIR || join(env.XDG_CACHE_HOME || join(homedir(), ".cache"), "omp-active");

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
};

/** What omp published for this pane, or null when it published nothing or the omp that did has gone. */
export function readActive(paneId: string, dir = activeDir()): Active | null {
  try {
    const o: unknown = JSON.parse(readFileSync(join(dir, `${paneId.replace(/^%/, "")}.json`), "utf8"));
    if (typeof o !== "object" || o === null) return null;
    const r = o as Record<string, unknown>;
    if (typeof r.pid !== "number" || !alive(r.pid)) return null;
    const s = (v: unknown) => (typeof v === "string" ? v : "");
    return { provider: s(r.provider), accountId: s(r.account_id), email: s(r.email) };
  } catch {
    return null;
  }
}

export function accountFor(agent: string, active: Active | null, snap: QuotaSnapshot): PaneAccount {
  const base = { agent, fetchedAt: snap.fetchedAt };
  const byId = (id: string) => snap.providers.find((p) => p.id === id);
  if (agent === "claude") {
    const p = byId("claude");
    return { ...base, provider: null, account: p ? p.label : null, windows: p?.windows ?? [] };
  }
  if (agent === "agy") {
    const p = byId("agy");
    return { ...base, provider: null, account: p ? p.label : null, windows: p?.windows ?? [] };
  }
  if (!active) return { ...base, provider: null, account: null, windows: [], note: "Account not published yet: it shows for an omp started after the account extension was installed." };
  const own = { ...base, provider: active.provider || null };
  if (active.provider !== "anthropic") return { ...own, account: active.email || null, windows: [], note: `No quota is tracked for ${active.provider || "this provider"}.` };
  const match = active.accountId ? snap.providers.find((p) => p.accountId === active.accountId) : undefined;
  return { ...own, account: active.email || match?.label || null, windows: match?.windows ?? [], ...(match ? {} : { note: "This account is not in the quota cache." }) };
}

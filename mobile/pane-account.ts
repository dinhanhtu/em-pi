// Which account an agent pane is using and what is left on it. omp pins an account to each session (`/session pin`) and
// its tmux-account extension writes the one in use to ~/.cache/omp-active/<pane>.json; Claude Code and agy use the one
// account the quota cache knows. The numbers are the quota cache's, so nothing here holds a credential.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Detected } from "./detect-account.ts";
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
  /** omp that has not published its account: the accounts it may be using, each with what is left. */
  candidates?: { label: string; windows: QuotaWindow[] }[];
}

/** An Anthropic account omp can pin to a session: `value` is what `/session pin` takes, an email or an account id (omp matches either exactly). */
export interface PinChoice {
  value: string;
  label: string;
  windows: QuotaWindow[];
}

export function pinChoices(snap: QuotaSnapshot): PinChoice[] {
  // The "claude" entry has an account id but no email.
  return snap.providers.filter((p) => p.id === "claude" || p.id.startsWith("omp-")).flatMap((p) => {
    const value = p.email || p.accountId;
    return value ? [{ value, label: p.label, windows: p.windows }] : [];
  });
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

/**
 * `modelProvider` is the provider of the model the omp session last switched to, read from its log: omp started before
 * the account extension was installed publishes nothing, but its provider is known, and the Anthropic accounts it may
 * be using are the ones in the quota cache. `detected` is what that omp said when asked (`/session pin active`).
 */
export function accountFor(agent: string, active: Active | null, snap: QuotaSnapshot, modelProvider: string | null = null, detected: Detected | null = null): PaneAccount {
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
  if (!active) return detected ? fromDetected(base, detected, snap) : unpublished(base, modelProvider, snap);
  const own = { ...base, provider: active.provider || null };
  if (active.provider !== "anthropic") return { ...own, account: active.email || null, windows: [], note: `No quota is tracked for ${active.provider || "this provider"}.` };
  const match = active.accountId ? snap.providers.find((p) => p.accountId === active.accountId) : undefined;
  return { ...own, account: active.email || match?.label || null, windows: match?.windows ?? [], ...(match ? {} : { note: "This account is not in the quota cache." }) };
}

const RESTART = "Restart omp in this pane to show the exact account.";

function unpublished(base: { agent: string; fetchedAt: number | null }, modelProvider: string | null, snap: QuotaSnapshot): PaneAccount {
  const own = { ...base, provider: modelProvider };
  if (modelProvider && modelProvider !== "anthropic") return { ...own, account: null, windows: [], note: `No quota is tracked for ${modelProvider}.` };
  const pool = snap.providers.filter((p) => p.id === "claude" || p.id.startsWith("omp-"));
  if (pool.length === 1) return { ...own, account: pool[0]!.label, windows: pool[0]!.windows, note: `The only Anthropic account in the quota cache. ${RESTART}` };
  if (pool.length === 0) return { ...own, account: null, windows: [], note: RESTART };
  return { ...own, account: null, windows: [], note: `This omp does not say which account it uses. ${RESTART}`, candidates: pool.map((p) => ({ label: p.label, windows: p.windows })) };
}

/** What omp answered when asked: its label for the account is an email or account id, which the quota cache's omp accounts carry. */
function fromDetected(base: { agent: string; fetchedAt: number | null }, d: Detected, snap: QuotaSnapshot): PaneAccount {
  const own = { ...base, provider: d.provider };
  if (d.account === null) return { ...own, account: null, windows: [], note: `omp has no signed-in ${d.provider} account to report.` };
  if (d.provider !== "anthropic") return { ...own, account: d.account, windows: [], note: `No quota is tracked for ${d.provider}.` };
  const label = d.account.toLowerCase();
  const pool = snap.providers.filter((p) => p.id === "claude" || p.id.startsWith("omp-"));
  const hit = pool.find((p) => (p.email && label.startsWith(p.email.toLowerCase())) || (p.accountId && label.includes(p.accountId.toLowerCase())));
  if (hit) return { ...own, account: d.account, windows: hit.windows };
  // The cache has no email for the Claude account, so it is the answer only when every omp account was ruled out by its email.
  const claude = pool.find((p) => p.id === "claude");
  const others = pool.filter((p) => p.id !== "claude");
  if (claude && others.every((p) => p.email)) return { ...own, account: d.account, windows: claude.windows, note: "Not one of the omp accounts in the quota cache, so taken to be the Claude account." };
  return { ...own, account: d.account, windows: [], note: "This account is not in the quota cache." };
}

// The account a pane's agent is signed in with, for the pane list: the same answer GET /api/panes/:id/account gives
// (pane-account.ts), but from files already on disk and the quota cache as it is, so a poll never waits on a refresh.

import { statSync } from "node:fs";
import { detectKey, detectedFor, stillAnswers } from "./detect-account.ts";
import { lastModelProvider } from "./omp-model.ts";
import { accountFor, readActive } from "./pane-account.ts";
import { QUOTA_CACHE, readQuota, type QuotaSnapshot } from "./quota.ts";

let cached: { mtimeMs: number; snap: QuotaSnapshot } | null = null;

/** The quota cache, read again only when its file changed. */
function quotaOnDisk(): QuotaSnapshot {
  try {
    const mtimeMs = statSync(QUOTA_CACHE).mtimeMs;
    if (cached?.mtimeMs !== mtimeMs) cached = { mtimeMs, snap: readQuota() };
    return cached.snap;
  } catch {
    return { fetchedAt: null, providers: [] };
  }
}

/** Who the agent in the pane is signed in as; null when it is not known (an omp that published nothing and was never asked, a provider with no account). */
export function accountName(agent: string, paneId: string, sessionFile: string | null, snap: QuotaSnapshot = quotaOnDisk()): string | null {
  const active = agent === "omp" ? readActive(paneId) : null;
  const modelProvider = agent === "omp" && !active && sessionFile ? lastModelProvider(sessionFile) : null;
  const saved = agent === "omp" && !active ? detectedFor(detectKey(paneId, sessionFile)) : null;
  const detected = saved && stillAnswers(saved, modelProvider) ? saved : null;
  return accountFor(agent, active, snap, modelProvider, detected).account;
}

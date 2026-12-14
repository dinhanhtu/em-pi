// The quota cache is refreshed by the status-bar script, which tmux runs only while a client is attached, so with
// nobody at the computer it goes stale. When a request finds it old, run that same script (found in tmux's own
// options, or MOBILE_QUOTA_REFRESH) and read the cache again. The script keeps the provider credentials; this
// server only starts it. Never more than one run at a time, and one try a minute.

import { $ } from "bun";
import { alibabaQuota } from "./alibaba-quota.ts";
import { tmuxStatus } from "./tmux-check.ts";
import { QUOTA_CACHE, readQuota, type QuotaSnapshot } from "./quota.ts";

const DEFAULT_MAX_AGE_S = 90;
const RETRY_MS = 60_000;
const WAIT_MS = 10_000;
const RUN_MS = 20_000;

/** The command that refreshes the cache: MOBILE_QUOTA_REFRESH (split on spaces), else the status-bar call in tmux's options. */
export function refreshCommand(tmuxOptions: string, env: Record<string, string | undefined> = process.env): string[] | null {
  const set = env.MOBILE_QUOTA_REFRESH?.trim();
  if (set) return set.split(/\s+/);
  const m = tmuxOptions.match(/#\((\S+)\s+(\S*ai-quota-status\.py)\b/);
  return m ? [m[1]!, m[2]!] : null;
}

async function runScript(): Promise<void> {
  // The status-bar call lives in tmux's options; with no tmux only MOBILE_QUOTA_REFRESH can name the script.
  const opts = tmuxStatus().available ? await $`tmux show-options -g`.nothrow().quiet() : null;
  const cmd = refreshCommand(opts?.stdout.toString("utf8") ?? "");
  if (!cmd) return;
  const proc = Bun.spawn(cmd, { stdout: "ignore", stderr: "ignore", stdin: "ignore", timeout: RUN_MS });
  await proc.exited;
}

export interface Deps {
  now?: () => number;
  run?: () => Promise<void>;
  waitMs?: number;
  maxAgeS?: number; // a cache older than this is refreshed first
}

/** A reader of the quota that refreshes a cache older than 90 s first, waiting up to 10 s for it. */
export function quotaReader(deps: Deps = {}): (file?: string) => Promise<QuotaSnapshot> {
  const { now = Date.now, run = runScript, waitMs = WAIT_MS, maxAgeS = DEFAULT_MAX_AGE_S } = deps;
  let inflight: Promise<void> | null = null;
  let lastTry = -Infinity;
  const snapshot = async (file: string): Promise<QuotaSnapshot> => {
    const snap = readQuota(file);
    if (snap.fetchedAt !== null && now() / 1000 - snap.fetchedAt <= maxAgeS) return snap;
    if (!inflight && now() - lastTry >= RETRY_MS) {
      lastTry = now();
      inflight = run().catch(() => {}).finally(() => { inflight = null; });
    }
    if (inflight) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([inflight, new Promise<void>((r) => { timer = setTimeout(r, waitMs); })]);
      clearTimeout(timer);
    }
    return readQuota(file);
  };
  return async (file = QUOTA_CACHE) => withAlibaba(await snapshot(file));
}

/** The strip also carries the Alibaba Token Plan, which the status-bar cache does not hold. */
async function withAlibaba(snap: QuotaSnapshot): Promise<QuotaSnapshot> {
  const alibaba = await alibabaQuota();
  return alibaba ? { ...snap, providers: [...snap.providers, alibaba] } : snap;
}

export const freshQuota = quotaReader();

import { usePoll } from "../hooks.ts";
import { timeAgo } from "../logic.ts";
import type { PaneAccount as Account } from "../types.ts";
import { Meter } from "./QuotaStrip.tsx";

/**
 * Above a pane's transcript: which agent this is, the account it is signed in with (for omp, the one pinned to the
 * session) and what is left of that account's 5h and 7d quota, with when each resets. An omp that does not say which
 * account it uses shows each account it may be using instead.
 */
export function PaneAccount({ paneId }: { paneId: string }) {
  const { data } = usePoll<Account>(`/api/panes/${encodeURIComponent(paneId)}/account`, 30000);
  if (!data) return null;
  const who = [data.agent, data.provider && data.provider !== data.agent ? data.provider : null, data.account].filter(Boolean).join(" \u00b7 ");
  const shown = data.windows.length > 0 || !!data.candidates?.length;
  const age = data.fetchedAt ? Date.now() - data.fetchedAt * 1000 : null;
  return (
    <section className="pane-account" aria-label="Agent account and remaining quota">
      <div className="pane-account-who">{who}</div>
      {data.windows.length > 0 && <div className="pane-account-meters">{data.windows.map((w) => <Meter key={w.key} w={w} />)}</div>}
      {data.candidates?.map((c) => (
        <div className="quota-row" key={c.label}>
          <span className="quota-name">{c.label}</span>
          {c.windows.map((w) => <Meter key={w.key} w={w} />)}
        </div>
      ))}
      {data.note && <div className="pane-account-note">{data.note}</div>}
      {age !== null && age > 300000 && shown && <div className="quota-stale">Quota numbers are {timeAgo(data.fetchedAt! * 1000)} old</div>}
    </section>
  );
}

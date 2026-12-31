import { useState } from "react";
import { quotaWorst, timeAgo } from "../logic.ts";
import { ChevronIcon } from "./icons.tsx";
import { QuotaRows } from "./QuotaStrip.tsx";
import { useQuota } from "./useQuota.ts";

const STALE_MS = 300_000;

/** The tmux second status bar for the phone: the tightest 5h/7d window per provider, on one line under the top bar of every screen so the remaining quota is never a tap away. Scrolls sideways rather than clipping a provider on a narrow phone. A tap opens every meter and reset time right under it, so the screen the user is on stays put. */
export function QuotaBar() {
  const { data } = useQuota();
  const [open, setOpen] = useState(false);
  if (!data) return null;
  const rows = quotaWorst(data.providers, { includePace: true });
  if (rows.length === 0) return null;
  const age = data.fetchedAt ? Date.now() - data.fetchedAt * 1000 : null;
  const old = age !== null && age > STALE_MS ? `Quota cache is ${timeAgo(data.fetchedAt! * 1000)} old` : null;
  return (
    <div className="quota-bar quota-stack">
      <button className="quota-bar-line" aria-expanded={open} aria-label={`AI quota remaining: ${rows.map((p) => `${p.label} ${p.text}`).join(", ")}`} title={old ?? (open ? "Hide the quota bars" : "Show quota bars and reset times")} onClick={() => setOpen(!open)}>
        <ChevronIcon up={open} />
        {rows.map((p) => (
          <span className="quota-bar-item" key={p.id}>
            <span className="quota-sum-name">{p.label}</span>{" "}
            <span className={p.tone === "ok" ? "" : p.tone}>{p.text}</span>
          </span>
        ))}
        {old && <span className="quota-bar-old" aria-hidden="true">old</span>}
      </button>
      {open && <QuotaRows providers={data.providers} />}
    </div>
  );
}

import { useEffect, useState } from "react";
import { post } from "../api.ts";
import type { NotifyPrefs as Prefs } from "../types.ts";

const KINDS: [key: "finish" | "needs" | "idle" | "digest" | "budget" | "quota", label: string, hint: string][] = [
  ["needs", "Needs you", "an agent is waiting on a question"],
  ["finish", "Finished", "an omp run ended"],
  ["idle", "Looks idle", "an agent went quiet (a guess, can be wrong)"],
  ["digest", "Daily summary", "the day's cost and tokens, once a day (set the time below)"],
  ["budget", "Daily budget", "the day's cost passed the limit you set"],
  ["quota", "Quota running low", "a 5h or 7d quota is down to 10% (checked every 15 minutes)"],
];

type State = { kind: "loading" } | { kind: "off"; why: string } | { kind: "ready"; endpoint: string; prefs: Prefs };

/** Which notifications this device gets, and quiet hours. Each change is saved at once, for this device only. */
export function NotifyPrefs() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return { kind: "off", why: "This browser cannot receive notifications (the Android app cannot either: use the web app in Chrome)." } as const;
      const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      if (!sub) return { kind: "off", why: "Notifications are off on this device: turn them on with the bell at the top of the dashboard." } as const;
      const { prefs } = await post<{ prefs: Prefs }>("/api/push/prefs", { endpoint: sub.endpoint });
      return { kind: "ready", endpoint: sub.endpoint, prefs } as const;
    })().then((s) => live && setState(s), (err: Error) => live && setState({ kind: "off", why: err.message }));
    return () => {
      live = false;
    };
  }, []);

  const save = async (next: Prefs) => {
    if (state.kind !== "ready") return;
    const before = state.prefs;
    setState({ ...state, prefs: next });
    setError(null);
    try {
      await post("/api/push/prefs", { endpoint: state.endpoint, prefs: next });
    } catch (err) {
      setState({ ...state, prefs: before });
      setError((err as Error).message);
    }
  };

  if (state.kind === "loading") return null;
  if (state.kind === "off") return <div className="notice">{state.why}</div>;
  const { prefs } = state;
  const quiet = prefs.quiet;
  return (
    <section aria-label="Notifications on this device">
      <h2 className="section">Notifications on this device</h2>
      {error && <div className="error" role="alert">{error}</div>}
      {KINDS.map(([key, label, hint]) => (
        <label className="snip-opt" key={key}>
          <input type="checkbox" checked={prefs[key] !== false} onChange={(e) => void save({ ...prefs, [key]: e.target.checked })} />
          <span><strong>{label}</strong> · {hint}</span>
        </label>
      ))}
      <label className="snip-opt">
        <input
          type="checkbox"
          checked={quiet !== null}
          onChange={(e) => void save({ ...prefs, quiet: e.target.checked ? { from: "22:00", to: "07:00", tz: Intl.DateTimeFormat().resolvedOptions().timeZone } : null })}
        />
        <span><strong>Quiet hours</strong> · hold every notification back</span>
      </label>
      {quiet && (
        <div className="quiet-times">
          <label>From <input type="time" value={quiet.from} onChange={(e) => e.target.value && void save({ ...prefs, quiet: { ...quiet, from: e.target.value } })} /></label>
          <label>To <input type="time" value={quiet.to} onChange={(e) => e.target.value && void save({ ...prefs, quiet: { ...quiet, to: e.target.value } })} /></label>
        </div>
      )}
    </section>
  );
}

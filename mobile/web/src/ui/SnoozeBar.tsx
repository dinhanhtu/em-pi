import { useState } from "react";
import { post } from "../api.ts";
import { go } from "../router.ts";

const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** Snooze for every device at once: while it runs the server sends no notification at all, questions and approvals included. */
export function SnoozeBar({ until, open, reload, held }: { until: number | null; open: boolean; reload: () => void; held: number }) {
  const [error, setError] = useState<string | null>(null);
  const active = until !== null && until > Date.now();
  if (!active && !open) return null;
  const set = async (minutes: number) => {
    setError(null);
    try {
      await post("/api/snooze", { minutes });
      reload();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  return (
    <section className="card" aria-label="Snooze all alerts">
      {active ? (
        <>
          <strong>Alerts snoozed until {clock(until)}</strong> · nothing is sent meanwhile, questions and approvals included, and it is not replayed afterwards.
          <div className="actions"><button onClick={() => void set(0)}>End snooze</button>
            <button onClick={() => go("#/alerts")}>Recent alerts{held ? ` (${held} held)` : ""}</button></div>
        </>
      ) : (
        <>
          <strong>Snooze all alerts</strong> · on every device, questions and approvals included.
          <div className="actions">
            <button onClick={() => void set(60)}>1 hour</button>
            <button onClick={() => void set(240)}>4 hours</button>
            <button onClick={() => go("#/alerts")}>Recent alerts{held ? ` (${held} held)` : ""}</button>
          </div>
        </>
      )}
      {error && <div className="error" role="alert">{error}</div>}
    </section>
  );
}

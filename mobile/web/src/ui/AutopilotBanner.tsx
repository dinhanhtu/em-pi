import { post } from "../api.ts";
import { usePoll } from "../hooks.ts";
import { go } from "../router.ts";

const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** On every screen while autopilot is answering for you, so a switch left on cannot be forgotten. */
export function AutopilotBanner() {
  const { data, reload } = usePoll<{ active: boolean; settings: { until: number | null } }>(document.visibilityState !== "hidden" ? "/api/autopilot" : null, 30_000);
  if (!data?.active || !data.settings.until) return null;
  return (
    <section className="card" aria-label="Autopilot is on">
      <strong>Autopilot is on until {clock(data.settings.until)}</strong> · it approves commit and push and takes recommended options.
      <div className="actions">
        <button className="danger" onClick={() => void post("/api/autopilot", { minutes: 0 }).then(reload, reload)}>Turn off</button>
        <button onClick={() => go("#/inbox")}>What it did</button>
      </div>
    </section>
  );
}

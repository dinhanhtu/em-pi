import { post } from "../api.ts";
import { untilLabel } from "../autopilotBanner.ts";
import { usePoll } from "../hooks.ts";
import { go } from "../router.ts";

/** On every list screen while autopilot is answering for you, so a switch left on cannot be forgotten. One row, so the list stays in view. */
export function AutopilotBanner() {
  const { data, reload } = usePoll<{ active: boolean; settings: { until: number | null } }>(document.visibilityState !== "hidden" ? "/api/autopilot" : null, 30_000);
  if (!data?.active || !data.settings.until) return null;
  const until = untilLabel(data.settings.until, Date.now());
  return (
    <section className="card autopilot-banner" aria-label="Autopilot is on">
      <button className="autopilot-banner-text" data-track="What the autopilot did" aria-label={`Autopilot is on until ${until}. It approves commit and push and takes recommended options. Open what it did`} onClick={() => go("#/inbox")}>
        <strong>Autopilot is on until {until}</strong>
        <span aria-hidden="true">{"\u203a"}</span>
      </button>
      <button className="danger" data-track="Turn off autopilot" onClick={() => void post("/api/autopilot", { minutes: 0 }).then(reload, reload)}>Turn off</button>
    </section>
  );
}

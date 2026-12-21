import { useEffect, useMemo, useState } from "react";

/** Counts down on the phone's own clock from what the server said was left, so the two clocks need not agree. */
export function AutopilotCountdown({ ms }: { ms: number }) {
  const base = useMemo(() => Date.now(), [ms]);
  const [now, setNow] = useState(base);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.ceil(Math.max(0, ms - Math.max(0, now - base)) / 1000);
  return <div className="sub autopilot-note waiting">{s === 0 ? "Autopilot is looking at it" : `Autopilot answers in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} unless you do`}</div>;
}

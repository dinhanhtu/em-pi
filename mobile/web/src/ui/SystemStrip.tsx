import { usePoll } from "../hooks.ts";
import { bytesLabel, minutesLabel, quotaTone } from "../logic.ts";
import type { SystemInfo } from "../types.ts";

function Row({ name, pct, note, tone, label }: { name: string; pct: number; note: string; tone: "ok" | "warn" | "bad"; label: string }) {
  const shown = Math.round(pct);
  return (
    <div className="system-row" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={shown} aria-label={label}>
      <span className="system-name">{name}</span>
      <span className="meter-track"><span className={`meter-fill ${tone}`} style={{ width: `${Math.max(2, shown)}%` }} /></span>
      <span className="system-note">{note}</span>
    </div>
  );
}

/** Host battery, CPU and RAM in use and free disk space. A battery that is charging or full never reads as low. */
export function SystemStrip() {
  const { data } = usePoll<SystemInfo>("/api/system", 60000);
  if (!data || (!data.battery && !data.cpu && !data.memory && !data.disk)) return null;
  const { battery: b, cpu: c, memory: m, disk: d } = data;
  const power = b && b.status !== "Discharging";
  const ramUsed = m ? (m.usedBytes / m.totalBytes) * 100 : 0;
  const diskFree = d ? (d.freeBytes / d.totalBytes) * 100 : 0;
  return (
    <section className="system" aria-label="Host battery, CPU, memory and disk">
      {b && (
        <Row
          name="Battery"
          pct={b.percent}
          tone={power ? "ok" : quotaTone(b.percent)}
          note={`${b.percent}% · ${b.minutesLeft ? `${minutesLabel(b.minutesLeft)} left` : b.status.toLowerCase()}`}
          label={`Battery ${b.percent}%, ${b.status}`}
        />
      )}
      {c && (
        <Row
          name="CPU"
          pct={c.percent}
          tone={quotaTone(100 - c.percent)}
          note={`${c.percent}% of ${c.cores} cores${c.load1 !== null ? ` · load ${c.load1.toFixed(1)}` : ""}`}
          label={`CPU ${c.percent}% busy across ${c.cores} cores${c.load1 !== null ? `, load average ${c.load1.toFixed(1)}` : ""}`}
        />
      )}
      {m && (
        <Row
          name="RAM"
          pct={ramUsed}
          tone={quotaTone(100 - ramUsed)}
          note={`${bytesLabel(m.usedBytes)} of ${bytesLabel(m.totalBytes)}${m.swapUsedBytes >= 256 * 1024 ** 2 ? ` · swap ${bytesLabel(m.swapUsedBytes)}` : ""}`}
          label={`${bytesLabel(m.usedBytes)} of ${bytesLabel(m.totalBytes)} memory in use${m.swapUsedBytes ? `, ${bytesLabel(m.swapUsedBytes)} swap` : ""}`}
        />
      )}
      {d && (
        <Row
          name="Disk"
          pct={diskFree}
          tone={quotaTone(diskFree)}
          note={`${bytesLabel(d.freeBytes)} free`}
          label={`${bytesLabel(d.freeBytes)} free of ${bytesLabel(d.totalBytes)} on ${d.path}`}
        />
      )}
    </section>
  );
}

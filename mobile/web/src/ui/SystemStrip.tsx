import { usePoll, useStoredFlag } from "../hooks.ts";
import { bytesLabel, compactSystemParts, minutesLabel, systemParts } from "../logic.ts";
import type { SystemInfo } from "../types.ts";
import { ChevronIcon } from "./icons.tsx";
import { systemOpenFlag, type SystemScreen } from "../systemOpen.ts";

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

/**
 * Host battery, CPU and RAM in use and free disk space. In compact mode it renders a single severity-sorted frosted bar
 * under the bottom nav that opens This PC on tap; in expanded mode (Stats) it opens to verbose bars.
 */
export function SystemStrip({ screen = "panes", compact = false }: { screen?: SystemScreen; compact?: boolean }) {
  const { data } = usePoll<SystemInfo>("/api/system", 60000);
  const flag = systemOpenFlag(screen);
  const [open, setOpen] = useStoredFlag(flag.key, flag.initial);
  if (!data || (!data.battery && !data.cpu && !data.memory && !data.disk)) return null;
  if (compact) {
    const parts = compactSystemParts(data);
    if (parts.length === 0) return null;
    return (
      <a className="quota-bar system-bar" href="#/pc" aria-label={`PC status: ${parts.map((p) => p.text).join(", ")}. Open This PC`} title="Open This PC">
        {parts.map((p) => (
          <span className={`quota-bar-item${p.tone === "ok" ? "" : ` ${p.tone}`}`} key={p.key}>{p.text}</span>
        ))}
      </a>
    );
  }
  const { battery: b, cpu: c, memory: m, disk: d } = data;
  const tone = Object.fromEntries(systemParts(data).map((p) => [p.key, p.tone])) as Record<string, "ok" | "warn" | "bad">;
  const ramUsed = m ? (m.usedBytes / m.totalBytes) * 100 : 0;
  const diskFree = d ? (d.freeBytes / d.totalBytes) * 100 : 0;
  return (
    <section className="system" aria-label="Host battery, CPU, memory and disk">
      <button className="system-sum" aria-expanded={open} onClick={() => setOpen(!open)} title={open ? "Hide the host details" : "Show battery, CPU, RAM and disk"}>
        <span className="system-line">
          <span className="system-who">This computer</span>{" "}
          {systemParts(data).map((p, i) => <span key={p.key}>{i > 0 && " \u00b7 "}<span className={p.tone === "ok" ? "" : p.tone}>{p.text}</span></span>)}
        </span>
        <ChevronIcon up={open} />
      </button>
      {open && b && (
        <Row
          name="Battery"
          pct={b.percent}
          tone={tone.battery!}
          note={`${b.percent}% · ${b.minutesLeft ? `${minutesLabel(b.minutesLeft)} left` : b.status.toLowerCase()}`}
          label={`Battery ${b.percent}%, ${b.status}`}
        />
      )}
      {open && c && (
        <Row
          name="CPU"
          pct={c.percent}
          tone={tone.cpu!}
          note={`${c.percent}% of ${c.cores} cores${c.load1 !== null ? ` · load ${c.load1.toFixed(1)}` : ""}`}
          label={`CPU ${c.percent}% busy across ${c.cores} cores${c.load1 !== null ? `, load average ${c.load1.toFixed(1)}` : ""}`}
        />
      )}
      {open && m && (
        <Row
          name="RAM"
          pct={ramUsed}
          tone={tone.ram!}
          note={`${bytesLabel(m.usedBytes)} of ${bytesLabel(m.totalBytes)}${m.swapUsedBytes >= 256 * 1024 ** 2 ? ` · swap ${bytesLabel(m.swapUsedBytes)}` : ""}`}
          label={`${bytesLabel(m.usedBytes)} of ${bytesLabel(m.totalBytes)} memory in use${m.swapUsedBytes ? `, ${bytesLabel(m.swapUsedBytes)} swap` : ""}`}
        />
      )}
      {open && d && (
        <Row
          name="Disk"
          pct={diskFree}
          tone={tone.disk!}
          note={`${bytesLabel(d.freeBytes)} free`}
          label={`${bytesLabel(d.freeBytes)} free of ${bytesLabel(d.totalBytes)} on ${d.path}`}
        />
      )}
    </section>
  );
}

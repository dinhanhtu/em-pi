// Host battery, CPU, memory and disk, read straight from sysfs, /proc and statfs. A desktop with no battery reports null.

import { readdirSync, readFileSync, statfsSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";

export interface Battery {
  percent: number;
  status: string; // Charging, Discharging, Full, Not charging
  minutesLeft: number | null; // only while discharging
}
export interface Cpu {
  percent: number; // busy share of all cores over a short sample
  cores: number;
  load1: number | null; // 1-minute load average
}
export interface Memory {
  totalBytes: number;
  usedBytes: number; // total minus what is available without swapping (free plus reclaimable cache), as `free` and htop count it
  swapUsedBytes: number;
}
export interface Disk {
  path: string;
  totalBytes: number;
  freeBytes: number;
}

const POWER = process.env.MOBILE_POWER_DIR ?? "/sys/class/power_supply";
const num = (file: string): number | null => {
  try {
    const n = Number(readFileSync(file, "utf8").trim());
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
};

export function readBattery(dir = POWER): Battery | null {
  let names: string[];
  try {
    names = readdirSync(dir).filter((n) => n.startsWith("BAT"));
  } catch {
    return null;
  }
  for (const name of names) {
    const base = join(dir, name);
    const percent = num(join(base, "capacity"));
    if (percent === null) continue;
    let status = "Unknown";
    try {
      status = readFileSync(join(base, "status"), "utf8").trim() || status;
    } catch {}
    // energy_* is µWh and power_now µW (charge_* µAh and current_now µA on other laptops): the ratio is hours either way.
    const now = num(join(base, "energy_now")) ?? num(join(base, "charge_now"));
    const rate = num(join(base, "power_now")) ?? num(join(base, "current_now"));
    const minutesLeft = status === "Discharging" && now !== null && rate ? Math.round((now / rate) * 60) : null;
    return { percent, status, minutesLeft };
  }
  return null;
}

export function readDisk(path = "/"): Disk | null {
  try {
    const s = statfsSync(path);
    return { path, totalBytes: s.blocks * s.bsize, freeBytes: s.bavail * s.bsize };
  } catch {
    return null;
  }
}

/** RAM from /proc/meminfo (values are kB). Null where the file or its fields are missing. */
export function readMemory(file = process.env.MOBILE_MEMINFO ?? "/proc/meminfo"): Memory | null {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return null;
  }
  const kb = (key: string): number | null => {
    const m = text.match(new RegExp(`^${key}:\\s+(\\d+) kB`, "m"));
    return m ? Number(m[1]) * 1024 : null;
  };
  const total = kb("MemTotal");
  const available = kb("MemAvailable");
  if (total === null || available === null || total <= 0) return null;
  const swapTotal = kb("SwapTotal") ?? 0;
  const swapFree = kb("SwapFree") ?? 0;
  return { totalBytes: total, usedBytes: Math.max(total - available, 0), swapUsedBytes: Math.max(swapTotal - swapFree, 0) };
}

/** Busy and total jiffies from the aggregate `cpu` line of /proc/stat (idle and iowait count as idle). */
export function parseCpuStat(text: string): { busy: number; total: number } | null {
  const line = text.split("\n", 1)[0] ?? "";
  if (!line.startsWith("cpu ")) return null;
  const v = line.trim().split(/\s+/).slice(1).map(Number);
  if (v.length < 4 || v.some((n) => !Number.isFinite(n))) return null;
  const total = v.slice(0, 8).reduce((a, b) => a + b, 0); // guest time is already inside user
  const idle = v[3]! + (v[4] ?? 0);
  return { busy: total - idle, total };
}

export function cpuPercent(a: { busy: number; total: number }, b: { busy: number; total: number }): number | null {
  const total = b.total - a.total;
  if (total <= 0) return null;
  return Math.min(100, Math.max(0, Math.round(((b.busy - a.busy) / total) * 100)));
}

/** CPU use over `sampleMs`, from two /proc/stat reads. Null where /proc/stat is missing. */
export async function readCpu(sampleMs = 250, file = process.env.MOBILE_CPUSTAT ?? "/proc/stat"): Promise<Cpu | null> {
  const read = () => {
    try {
      return parseCpuStat(readFileSync(file, "utf8"));
    } catch {
      return null;
    }
  };
  const a = read();
  if (!a) return null;
  await new Promise((r) => setTimeout(r, sampleMs));
  const b = read();
  const percent = b && cpuPercent(a, b);
  if (percent === null || percent === undefined) return null;
  let load1: number | null = null;
  try {
    const n = Number(readFileSync("/proc/loadavg", "utf8").split(" ", 1)[0]);
    load1 = Number.isFinite(n) ? n : null;
  } catch {}
  return { percent, cores: cpus().length || 1, load1 };
}

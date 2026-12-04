// Host battery, memory and disk, read straight from sysfs, /proc and statfs. A desktop with no battery reports null.

import { readdirSync, readFileSync, statfsSync } from "node:fs";
import { join } from "node:path";

export interface Battery {
  percent: number;
  status: string; // Charging, Discharging, Full, Not charging
  minutesLeft: number | null; // only while discharging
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

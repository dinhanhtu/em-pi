// Host battery and disk, read straight from sysfs and statfs. A desktop with no battery reports null.

import { readdirSync, readFileSync, statfsSync } from "node:fs";
import { join } from "node:path";

export interface Battery {
  percent: number;
  status: string; // Charging, Discharging, Full, Not charging
  minutesLeft: number | null; // only while discharging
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

// How low a quota window must be before a warning is pushed (percent left). One setting for the whole server, since the
// check runs once for everyone; kept in the config folder.

import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";

export const LEVELS = [5, 10, 20, 30] as const;
export const DEFAULT_LEVEL = 10;
const FILE = join(CONFIG_DIR, "quota-level.json");

export const validLevel = (n: unknown): n is number => typeof n === "number" && (LEVELS as readonly number[]).includes(n);

export function readLevel(file = FILE): number {
  try {
    const o = JSON.parse(readFileSync(file, "utf8")) as { level?: unknown };
    return validLevel(o.level) ? o.level : DEFAULT_LEVEL;
  } catch {
    return DEFAULT_LEVEL;
  }
}

export function saveLevel(level: number, file = FILE): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ level }), { mode: 0o600 });
  chmodSync(file, 0o600);
}

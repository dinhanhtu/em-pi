import { existsSync, statSync } from "node:fs";
import { delimiter, join } from "node:path";

// tmux is the pane substrate; every other page (Stats, Sessions, Tasks, Routines, Git) reads files or the em database.
// So tmux stays optional: a host without it keeps the dashboard, and the panes page, the pane actions and the terminal
// say how to get tmux instead of failing one pane at a time.

export type TmuxStatus = { available: true } | { available: false; hint: string };

const HINTS: Record<string, string> = {
  linux: "Install it, then reload this page: sudo apt install tmux (or dnf install tmux, pacman -S tmux, nix profile add nixpkgs#tmux).",
  darwin: "Install it, then reload this page: brew install tmux.",
  win32: "tmux does not run natively on Windows: run em-pi inside WSL2, or install a tmux-compatible server such as psmux.",
};

/** Looks along PATH as it is now: Bun.which resolves against the PATH the process started with, so installing tmux later would never show up. */
const onPath = (name: string): string | null => {
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (!dir) continue;
    const file = join(dir, name);
    if (existsSync(file) && statSync(file).isFile()) return file;
  }
  return null;
};

const CACHE_MS = 30_000;
let memo: { at: number; value: TmuxStatus } | null = null;

/** Whether tmux is on PATH, re-checked every 30 s so installing it shows up without restarting the dashboard. */
export function tmuxStatus(which = onPath, platform = process.platform, now = Date.now()): TmuxStatus {
  if (memo && now >= memo.at && now - memo.at < CACHE_MS) return memo.value;
  const value: TmuxStatus = which("tmux")
    ? { available: true }
    : { available: false, hint: HINTS[platform] ?? "Install tmux, then reload this page." };
  memo = { at: now, value };
  return value;
}

/** Test hook: forget the cached answer. */
export function resetTmuxStatus(): void {
  memo = null;
}
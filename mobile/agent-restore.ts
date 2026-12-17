// A reboot ends every agent, and neither tmux nor rex brings a process back. The dashboard therefore remembers which
// agents are open (folder and which agent) and, on the first start of a new boot, opens each again with --continue so
// it picks its last session up. A dashboard restart within the same boot restores nothing: its agents are still running.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";
import { launchHost } from "./agents.ts";
import { LAUNCH_AGENTS, isLaunchAgent, type LaunchAgent } from "./launch.ts";
import { listPanes, sendLiteralLine } from "./panes.ts";
import { openWindow, pickSession } from "./projects.ts";
import type { PaneInfo } from "./tmux.ts";

export interface Remembered {
  agent: LaunchAgent;
  cwd: string;
}
export interface Memory {
  boot: string;
  agents: Remembered[];
}

/** Every agent at once would start a dozen of them in the first seconds of a boot, which is how the machine ran out of memory before. */
export const MAX_RESTORED = 8;
/** Gap between two starts, so their startup does not all land together. */
export const STAGGER_MS = 2_000;
const SAMPLE_MS = 30_000;

/** An agent is told apart by its folder: two `--continue` in one folder would open the same session twice. */
export function rememberable(panes: Pick<PaneInfo, "command" | "cwd">[]): Remembered[] {
  const seen = new Set<string>();
  const out: Remembered[] = [];
  for (const p of panes) {
    if (!isLaunchAgent(p.command) || !p.cwd.startsWith("/") || seen.has(`${p.command} ${p.cwd}`)) continue;
    seen.add(`${p.command} ${p.cwd}`);
    out.push({ agent: p.command, cwd: p.cwd });
  }
  return out;
}

export const resumeLine = (agent: LaunchAgent): string => `${LAUNCH_AGENTS[agent]} --continue`;

/** Changes when the machine reboots, and only then. */
export const currentBoot = (): string => {
  try {
    return readFileSync("/proc/sys/kernel/random/boot_id", "utf8").trim();
  } catch {
    return "";
  }
};

export class AgentMemory {
  constructor(private readonly file = join(CONFIG_DIR, "open-agents.json")) {}

  read(): Memory | null {
    try {
      const m = JSON.parse(readFileSync(this.file, "utf8")) as Partial<Memory>;
      if (typeof m.boot !== "string" || !Array.isArray(m.agents)) return null;
      return { boot: m.boot, agents: m.agents.filter((a): a is Remembered => !!a && isLaunchAgent(a.agent) && typeof a.cwd === "string" && a.cwd.startsWith("/")) };
    } catch {
      return null;
    }
  }

  write(m: Memory): void {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(m), { mode: 0o600 });
    renameSync(tmp, this.file);
  }
}

export interface RestoreDeps {
  exists(dir: string): boolean;
  /** Opens a shell in the folder; the pane id, or null. */
  open(dir: string, name: string): Promise<string | null>;
  atShell(paneId: string): Promise<boolean>;
  type(paneId: string, line: string): Promise<void>;
  sleep(ms: number): Promise<void>;
  log(line: string): void;
}

/** Starts the agents remembered from an earlier boot; returns how many were started. */
export async function restoreAgents(memory: Memory | null, boot: string, deps: RestoreDeps): Promise<number> {
  if (!memory || memory.boot === boot) return 0;
  let started = 0;
  for (const { agent, cwd } of memory.agents.slice(0, MAX_RESTORED)) {
    if (!deps.exists(cwd)) {
      deps.log(`restore: ${cwd} is gone, skipped ${agent}`);
      continue;
    }
    if (started) await deps.sleep(STAGGER_MS);
    const paneId = await deps.open(cwd, basename(cwd));
    if (!paneId || !(await deps.atShell(paneId))) {
      deps.log(`restore: no shell to start ${agent} in ${cwd}`);
      continue;
    }
    await deps.type(paneId, resumeLine(agent));
    started++;
  }
  if (memory.agents.length > MAX_RESTORED) deps.log(`restore: ${memory.agents.length - MAX_RESTORED} more agents were open; started the first ${MAX_RESTORED}`);
  return started;
}

const realDeps: RestoreDeps = {
  exists: existsSync,
  open: async (dir, name) => {
    const r = await openWindow(dir, name, await pickSession());
    return r.ok ? r.paneId : null;
  },
  // A shell that is still reading its startup files holds typed input until it is ready, so the first prompt is enough.
  atShell: async (paneId) => {
    for (let i = 0; i < 50; i++) {
      if (launchHost((await listPanes()).find((p) => p.paneId === paneId)?.command ?? "") === "shell") return true;
      await Bun.sleep(100);
    }
    return false;
  },
  type: sendLiteralLine,
  sleep: (ms) => Bun.sleep(ms),
  log: (line) => console.log(line),
};

/**
 * Restores after a reboot, then keeps the memory current. Sampling only begins once the restore is done: at boot
 * there are no panes yet, and a sample taken first would overwrite what is still to be restored.
 */
export async function startAgentMemory(memory = new AgentMemory(), deps = realDeps, boot = currentBoot()): Promise<void> {
  if (!boot) return;
  const n = await restoreAgents(memory.read(), boot, deps).catch((e: unknown) => (deps.log(`restore failed: ${e}`), 0));
  if (n) deps.log(`restore: started ${n} agent(s) after the reboot`);
  let last = "";
  const sample = async () => {
    const agents = rememberable(await listPanes());
    const json = JSON.stringify(agents);
    if (json === last) return;
    last = json;
    memory.write({ boot, agents });
  };
  setInterval(() => void sample().catch(() => {}), SAMPLE_MS).unref();
  void sample().catch(() => {});
}

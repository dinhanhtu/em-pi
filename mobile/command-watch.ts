// "Notify when done" for a pane that is not an agent: a build, a test run, an ssh session. The pane's foreground program
// goes back to a shell when the command ends, so a watched pane whose program is a shell again is announced once. Agents
// have their own finish detection (notify.ts) and use the same watch list, so they are left to it.

import { basename } from "node:path";
import { agentOf, launchHost } from "./agents.ts";
import { paneWatches, takeWatch } from "./pane-watches.ts";
import type { PushPayload } from "./push.ts";
import { capturePane, listPanes, type PaneInfo } from "./panes.ts";

export interface CommandWatchDeps {
  panes: () => Promise<PaneInfo[]>;
  capture: (paneId: string) => Promise<string>;
  watching: () => string[];
  take: (paneId: string) => boolean;
}

const real: CommandWatchDeps = { panes: listPanes, capture: (id) => capturePane(id, 30), watching: () => paneWatches().active(), take: (id) => takeWatch(id) };

/** The last line of output before the prompt that came back: what the command last said. */
export function lastOutput(screen: string): string {
  const lines = screen.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length > 1 && /[$#%>❯]$/.test(lines[lines.length - 1]!)) lines.pop();
  return lines.pop() ?? "";
}

export class CommandWatch {
  constructor(private readonly deliver: (p: PushPayload) => Promise<unknown>, private readonly deps: CommandWatchDeps = real) {}

  async tick(): Promise<void> {
    const ids = this.deps.watching();
    if (ids.length === 0) return;
    const panes = await this.deps.panes();
    for (const id of ids) {
      const pane = panes.find((p) => p.paneId === id);
      if (!pane) {
        this.deps.take(id); // the pane is gone, and ids start again from %0: the watch must not wait for the next pane to take the number
        continue;
      }
      if (agentOf(pane.command) || launchHost(pane.command) !== "shell" || !this.deps.take(id)) continue;
      await this.deliver({ title: `Command finished · ${basename(pane.cwd)}`, body: lastOutput(await this.deps.capture(id)).slice(0, 140) || "(no output)", paneId: id, tag: `finish-${id}` });
    }
  }

  start(everyMs = 3_000): void {
    let running = false;
    setInterval(async () => {
      if (running) return;
      running = true;
      try {
        await this.tick();
      } catch (err) {
        console.warn(`command watch: ${(err as Error).message}`);
      } finally {
        running = false;
      }
    }, everyMs).unref();
  }
}

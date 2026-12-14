// Wires the queue runner to the real tmux panes and starts its timer.

import { listPanes } from "./panes.ts";
import { QueueRunner } from "./queue-runner.ts";
import type { PushPayload } from "./push.ts";
import type { QueueStore } from "./queued.ts";
import { getScreen, sendText } from "./screen.ts";

export function startQueueRunner(store: QueueStore, deliver: (p: PushPayload) => Promise<number>, everyMs = 4000): void {
  const runner = new QueueRunner(store, {
    panes: listPanes,
    probe: async (paneId) => {
      const s = await getScreen(paneId, 20);
      return s.ok ? { status: s.agentStatus, agent: s.agent } : null;
    },
    send: async (paneId, text) => (await sendText(paneId, text)).ok,
    tell: deliver,
  });
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await runner.tick();
    } catch (err) {
      console.warn(`queued messages: ${(err as Error).message}`);
    } finally {
      running = false;
    }
  }, everyMs).unref();
}

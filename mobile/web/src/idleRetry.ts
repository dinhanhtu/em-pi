// A command the server only types into an idle agent (it answers "try again when it is idle" while the agent works):
// the pane someone is talking to is working whenever they look, so the button waits for the end of the run and goes then.

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export const isBusyError = (e: unknown): boolean => e instanceof Error && e.message.includes("try again when it is idle");

export interface Retry {
  stopped: () => boolean; // the person cancelled or left the page
  onWaiting: () => void;
  wait?: (ms: number) => Promise<void>;
  ms?: number;
  tries?: number;
}

/** Runs `attempt` until the agent is idle for it. Resolves "done", or "stopped" when cancelled, or "gave up" after `tries` waits. Any other error is thrown. */
export async function whenIdle(attempt: () => Promise<unknown>, o: Retry): Promise<"done" | "stopped" | "gave up"> {
  for (let i = 0; i <= (o.tries ?? 150); i++) {
    if (o.stopped()) return "stopped";
    try {
      await attempt();
      return "done";
    } catch (err) {
      if (!isBusyError(err)) throw err;
    }
    o.onWaiting();
    await (o.wait ?? sleep)(o.ms ?? 4000);
  }
  return "gave up";
}

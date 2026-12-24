// One run of an async job at a time, for the client's timers and its keys.

/**
 * `job` runs one at a time. A timer tick that finds a run going does nothing (a slow server must not collect a queue of reads).
 * Any other call that finds one going asks for one more run right after it and waits for that, so what it gets back is never
 * older than the call: a key press reads the screen it changed, not the one a tick started before it.
 */
export function coalesce(job: () => Promise<void>): (timer?: boolean) => Promise<void> {
  let running: Promise<void> | null = null;
  let again = false;
  return (timer = false) => {
    if (running) {
      if (!timer) again = true;
      return running;
    }
    running = (async () => {
      do {
        again = false;
        await job();
      } while (again);
    })().finally(() => (running = null));
    return running;
  };
}

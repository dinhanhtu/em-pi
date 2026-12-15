export interface PollSteps<T> {
  read: () => Promise<T>;
  /** Hidden pages skip the read but keep the timer, so polling resumes on return. */
  visible: () => boolean;
  ms: number;
  /** A failed read that answers this is gone for good: the loop ends. */
  gone?: (err: unknown) => boolean;
  /** A failed read this says not to show yet (a blip while data is on screen). */
  quiet: (err: unknown, misses: number, had: boolean) => boolean;
  onData: (next: T) => void;
  onError: (message: string) => void;
  onGone: () => void;
  onSettled: () => void;
}

/** Reads now and then every `ms`; the returned stop ends this loop and no other.
 *  Liveness is per loop, not shared with the next one a re-render starts: a read still in flight when the url changed
 *  used to find the flag true again and re-arm its timer forever, so stepping between panes left a poll behind for each. */
export function pollLoop<T>(s: PollSteps<T>): () => void {
  let live = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let misses = 0;
  let had = false;
  const run = async () => {
    if (s.visible()) {
      try {
        const next = await s.read();
        misses = 0;
        had = true;
        if (live) s.onData(next);
      } catch (err) {
        if (s.gone?.(err)) {
          if (live) s.onGone();
          return;
        }
        misses++;
        if (live && !(s.ms > 0 && s.quiet(err, misses, had))) s.onError((err as Error).message);
      }
      if (live) s.onSettled();
    }
    if (s.ms > 0 && live) timer = setTimeout(run, s.ms);
  };
  void run();
  return () => {
    live = false;
    clearTimeout(timer);
  };
}

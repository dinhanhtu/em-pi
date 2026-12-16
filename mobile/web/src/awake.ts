// Keeps the phone's screen on while an agent works in the open pane: watching a long run meant touching the screen every
// 30 s so it would not dim. The lock is let go after a quiet spell, so a phone left on a desk does not stay lit for hours.

/** With no touch or key for this long the screen may dim again. */
export const AWAKE_IDLE_MS = 5 * 60_000;

export interface Lock {
  release(): Promise<void>;
}

export interface AwakeEnv {
  /** Asks the browser to hold the screen on; absent in browsers without the Screen Wake Lock API. */
  request?: () => Promise<Lock>;
  visible: () => boolean;
  /** Calls back when the page is shown or hidden; returns the way to stop listening. */
  onVisibility: (cb: () => void) => () => void;
  /** Calls back on any touch, click or key; returns the way to stop listening. */
  onActivity: (cb: () => void) => () => void;
  setTimer: (cb: () => void, ms: number) => unknown;
  clearTimer: (t: unknown) => void;
}

/** Holds the screen on until the returned function is called. A browser drops the lock itself when the page is hidden, so it is asked for again on return. */
export function keepScreenOn(env: AwakeEnv): () => void {
  if (!env.request) return () => {};
  let lock: Lock | null = null;
  let pending = false;
  let stopped = false;
  let idle = false;
  let timer: unknown;

  const drop = () => {
    const held = lock;
    lock = null;
    void held?.release().catch(() => {});
  };
  const acquire = () => {
    if (stopped || idle || lock || pending || !env.visible()) return;
    pending = true;
    env.request!().then(
      (got) => {
        pending = false;
        if (stopped || idle || !env.visible()) void got.release().catch(() => {});
        else lock = got;
      },
      // Refused (a low battery, a power-saving mode): the screen simply dims as it always did.
      () => { pending = false; },
    );
  };
  const arm = () => {
    env.clearTimer(timer);
    timer = env.setTimer(() => { idle = true; drop(); }, AWAKE_IDLE_MS);
  };

  const offVisibility = env.onVisibility(() => {
    if (!env.visible()) lock = null; // already released by the browser
    else acquire();
  });
  const offActivity = env.onActivity(() => {
    idle = false;
    arm();
    acquire();
  });
  arm();
  acquire();

  return () => {
    stopped = true;
    env.clearTimer(timer);
    offVisibility();
    offActivity();
    drop();
  };
}

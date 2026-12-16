import type { AwakeEnv, Lock } from "./awake.ts";

// Kept apart from awake.ts so the logic there stays free of DOM types and testable under bun.
/** The real page: touches and keys count as activity. */
export function browserAwakeEnv(): AwakeEnv {
  const wake = (navigator as Navigator & { wakeLock?: { request(type: "screen"): Promise<Lock> } }).wakeLock;
  const listen = (target: EventTarget, events: string[], cb: () => void) => {
    events.forEach((e) => target.addEventListener(e, cb, { passive: true }));
    return () => events.forEach((e) => target.removeEventListener(e, cb));
  };
  return {
    request: wake ? () => wake.request("screen") : undefined,
    visible: () => document.visibilityState === "visible",
    onVisibility: (cb) => listen(document, ["visibilitychange"], cb),
    onActivity: (cb) => listen(window, ["pointerdown", "keydown", "scroll"], cb),
    setTimer: (cb, ms) => window.setTimeout(cb, ms),
    clearTimer: (t) => window.clearTimeout(t as number),
  };
}

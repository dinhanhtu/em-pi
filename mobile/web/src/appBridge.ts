// The Android app's channel to the page. The app answers on `EmPiApp` only in pages of the paired dashboard's own origin
// (a WebMessageListener with an origin rule), so a framed page from anywhere else - the sandboxed diagram preview included -
// finds no object here and cannot reach the microphone, the phone's voice, the notification switch or what was shared.
// A browser has no such object: `appBridge()` is null there.

interface Port {
  postMessage(message: string): void;
  onmessage: ((event: { data: unknown }) => void) | null;
}
type Env = { EmPiApp?: Port };

export interface AppEvent {
  event: string;
  [key: string]: unknown;
}

export interface AppBridge {
  /** Asks the app and waits for its answer; rejects when the app reports an error. */
  call<T>(op: string, ...args: unknown[]): Promise<T>;
  /** Tells the app something that needs no answer. */
  send(op: string, ...args: unknown[]): void;
  /** Runs `fn` for every event the app pushes (the end of a spoken sentence). */
  onEvent(fn: (event: AppEvent) => void): void;
}

const bridges = new WeakMap<Port, AppBridge>();

/** The bridge when running inside the Android app, else null. */
export function appBridge(env: Env = globalThis as Env): AppBridge | null {
  const port = env.EmPiApp;
  if (typeof port?.postMessage !== "function") return null;
  const known = bridges.get(port);
  if (known) return known;
  let seq = 0;
  const waiting = new Map<number, { ok: (v: unknown) => void; fail: (e: Error) => void }>();
  const listeners: ((event: AppEvent) => void)[] = [];
  port.onmessage = (e) => {
    let msg: { id?: unknown; ok?: unknown; value?: unknown; error?: unknown; event?: unknown };
    try {
      msg = JSON.parse(String(e.data));
    } catch {
      return;
    }
    if (typeof msg.event === "string") {
      for (const fn of listeners) fn(msg as AppEvent);
      return;
    }
    const w = typeof msg.id === "number" ? waiting.get(msg.id) : undefined;
    if (!w) return;
    waiting.delete(msg.id as number);
    if (msg.ok === true) w.ok(msg.value);
    else w.fail(new Error(typeof msg.error === "string" ? msg.error : "The app refused."));
  };
  const bridge: AppBridge = {
    call: <T>(op: string, ...args: unknown[]) =>
      new Promise<T>((ok, fail) => {
        const id = ++seq;
        waiting.set(id, { ok: ok as (v: unknown) => void, fail });
        port.postMessage(JSON.stringify({ id, op, args }));
      }),
    send: (op, ...args) => port.postMessage(JSON.stringify({ op, args })),
    onEvent: (fn) => void listeners.push(fn),
  };
  bridges.set(port, bridge);
  return bridge;
}

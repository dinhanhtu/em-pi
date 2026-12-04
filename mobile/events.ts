// GET /api/events: a Server-Sent Events stream of the notifications the server would push. The Android app keeps it
// open (a WebView cannot receive web push) and shows each event as a native notification. Same payloads as web push;
// the app's own notification channels take the place of per-device settings.

import { requireWrite } from "./auth.ts";
import type { PushPayload } from "./push.ts";

export const HEARTBEAT_MS = 15_000;

export class EventHub {
  private readonly listeners = new Set<(p: PushPayload) => void>();

  get size(): number {
    return this.listeners.size;
  }

  subscribe(listener: (p: PushPayload) => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  /** Hands the payload to every open stream; the number reached. */
  publish(payload: PushPayload): number {
    for (const l of this.listeners) l(payload);
    return this.listeners.size;
  }
}

export function handleEvents(
  req: Request,
  url: URL,
  srv: { timeout(req: Request, seconds: number): void },
  token: string | null,
  hub: EventHub,
  heartbeatMs = HEARTBEAT_MS,
): Response | null {
  if (url.pathname !== "/api/events" || req.method !== "GET") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  srv.timeout(req, 0); // a quiet stream is not an idle connection
  const enc = new TextEncoder();
  let cleanup = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (s: string) => {
        try {
          controller.enqueue(enc.encode(s));
        } catch {
          cleanup();
        }
      };
      const unsubscribe = hub.subscribe((p) => write(`data: ${JSON.stringify(p)}\n\n`));
      const beat = setInterval(() => write(": ping\n\n"), heartbeatMs);
      cleanup = () => {
        clearInterval(beat);
        unsubscribe();
      };
      req.signal.addEventListener("abort", cleanup);
      write("retry: 3000\n: connected\n\n");
    },
    cancel: () => cleanup(),
  });
  return new Response(body, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache", "x-accel-buffering": "no" } });
}

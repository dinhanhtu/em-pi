// A stand-in for the Android app's `EmPiApp` message port: answers each request with the handler for its op, as the app does.
type Handler = (...args: unknown[]) => unknown;

export function fakeApp(handlers: Record<string, Handler>) {
  const sent: { id?: number; op: string; args: unknown[] }[] = [];
  const port = {
    onmessage: null as ((e: { data: unknown }) => void) | null,
    postMessage(raw: string) {
      const msg = JSON.parse(raw) as { id?: number; op: string; args: unknown[] };
      sent.push(msg);
      if (msg.id === undefined) return;
      try {
        const value = handlers[msg.op]?.(...msg.args);
        port.onmessage?.({ data: JSON.stringify({ id: msg.id, ok: true, value }) });
      } catch (e) {
        port.onmessage?.({ data: JSON.stringify({ id: msg.id, ok: false, error: (e as Error).message }) });
      }
    },
  };
  /** The app pushes an event to the page. */
  const push = (event: Record<string, unknown>) => port.onmessage?.({ data: JSON.stringify(event) });
  return { env: { EmPiApp: port }, sent, push };
}

/** Lets promise callbacks that the fake port settled synchronously run. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 8; i++) await Promise.resolve();
}

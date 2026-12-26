// The dashboard's HTTP API as the text client uses it: the same server the phone talks to, so every screen shows what the phone shows.

import { gatewayStatus } from "../web/src/logic.ts";

export class ApiError extends Error {}

export class Api {
  constructor(
    readonly base: string,
    private readonly token: string | null,
  ) {}

  /** Told of every answer (`status` 0: none came), for the usage log. */
  onResult: ((method: string, path: string, status: number, gatewayPage: boolean) => void) | null = null;

  private headers(json = false): Record<string, string> {
    return { ...(this.token ? { authorization: `Bearer ${this.token}` } : {}), ...(json ? { "content-type": "application/json" } : {}) };
  }

  private async read<T>(res: Response): Promise<T> {
    if (res.status === 401) throw new ApiError("The token was refused: set MOBILE_DASHBOARD_TOKEN or pass --token.");
    const body = (await res.json().catch(() => null)) as (T & { ok?: boolean; error?: string }) | null;
    if (!body) throw new ApiError(`The server answered ${res.status} without JSON.`);
    if (body.ok === false) throw new ApiError(body.error ?? `Request failed (${res.status}).`);
    return body;
  }

  /** A dropped connection says nothing useful in Bun's words ("pass `verbose: true`"); what it means here is that the server is away. */
  private async send(path: string, init: RequestInit): Promise<Response> {
    const method = init.method ?? "GET";
    try {
      const res = await fetch(`${this.base}${path}`, init);
      this.onResult?.(method, path, res.status, gatewayStatus(res.status) && !(res.headers.get("content-type") ?? "").includes("json"));
      return res;
    } catch {
      this.onResult?.(method, path, 0, true);
      throw new ApiError("Lost the connection to the server (it may be restarting). Try again in a few seconds.");
    }
  }

  /** A read is retried once: a kept-alive connection the server or tunnel closed while idle fails on first use, and the next one is fresh. */
  async get<T>(path: string): Promise<T> {
    const res = await this.send(path, { headers: this.headers() }).catch(() => this.send(path, { headers: this.headers() }));
    return this.read<T>(res);
  }

  async post<T = { ok: boolean }>(path: string, data?: unknown): Promise<T> {
    return this.read<T>(await this.send(path, { method: "POST", headers: this.headers(true), body: data === undefined ? undefined : JSON.stringify(data) }));
  }

  /** Raw bytes, as the phone's attach does: the content type says what they are. */
  async upload<T = { ok: boolean }>(path: string, bytes: Uint8Array, contentType: string): Promise<T> {
    return this.read<T>(await this.send(path, { method: "POST", headers: { ...this.headers(), "content-type": contentType }, body: bytes }));
  }

  /** A file the server hosts (a session's picture): the bytes and what the server says they are. */
  async bytes(path: string): Promise<{ bytes: Uint8Array; type: string }> {
    const res = await this.send(path, { headers: this.headers() });
    if (res.status === 401) throw new ApiError("The token was refused: set MOBILE_DASHBOARD_TOKEN or pass --token.");
    if (!res.ok) throw new ApiError(`The server answered ${res.status} for that file.`);
    return { bytes: new Uint8Array(await res.arrayBuffer()), type: res.headers.get("content-type") ?? "" };
  }

  async put<T = { ok: boolean }>(path: string, data?: unknown): Promise<T> {
    return this.read<T>(await this.send(path, { method: "PUT", headers: this.headers(true), body: data === undefined ? undefined : JSON.stringify(data) }));
  }

  async del<T = { ok: boolean }>(path: string): Promise<T> {
    return this.read<T>(await this.send(path, { method: "DELETE", headers: this.headers() }));
  }

  /** The notifications the server would push, as they happen; reconnects until `signal` aborts. */
  async watch(onEvent: (e: { title: string; body: string; kind?: string | null }) => void, signal: AbortSignal): Promise<void> {
    for (let wait = 1000; !signal.aborted; wait = Math.min(wait * 2, 30_000)) {
      try {
        const res = await fetch(`${this.base}/api/events`, { headers: this.headers(), signal });
        if (!res.ok || !res.body) continue;
        wait = 500;
        let buf = "";
        const dec = new TextDecoder();
        for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
          buf += dec.decode(chunk, { stream: true });
          for (let at = buf.indexOf("\n\n"); at >= 0; at = buf.indexOf("\n\n")) {
            const data = buf.slice(0, at).split("\n").find((l) => l.startsWith("data: "));
            buf = buf.slice(at + 2);
            if (data) {
              try {
                onEvent(JSON.parse(data.slice(6)));
              } catch {
                // a comment or a half event
              }
            }
          }
        }
      } catch {
        // dropped or refused: wait and try again
      }
      await Bun.sleep(wait);
    }
  }
}

import { describe, expect, test } from "bun:test";
import { EventHub, handleEvents } from "../events.ts";
import type { PushPayload } from "../push.ts";

const payload: PushPayload = { title: "omp needs you · x", body: "pick one", paneId: "%3", tag: "finish-%3", kind: "needs" };
const srv = { timeout: () => {} };
const open = (hub: EventHub, token: string | null = "t", auth = "Bearer t", ms = 20) => {
  const ac = new AbortController();
  const req = new Request("http://x/api/events", { headers: auth ? { authorization: auth } : {}, signal: ac.signal });
  return { res: handleEvents(req, new URL(req.url), srv, token, hub, ms)!, ac };
};

async function readUntil(res: Response, want: RegExp): Promise<string> {
  const reader = res.body!.getReader();
  let seen = "";
  const dec = new TextDecoder();
  while (!want.test(seen)) {
    const { value, done } = await Promise.race([reader.read(), Bun.sleep(2000).then(() => ({ value: undefined, done: true }))]);
    if (done) break;
    seen += dec.decode(value);
  }
  reader.releaseLock();
  return seen;
}

describe("the events stream", () => {
  test("sends each published notification as an event, after a retry hint", async () => {
    const hub = new EventHub();
    const { res, ac } = open(hub);
    expect(res.headers.get("content-type")).toBe("text/event-stream");
    expect(hub.size).toBe(1);
    expect(hub.publish(payload)).toBe(1);
    const text = await readUntil(res, /data: .*\n\n/);
    expect(text.startsWith("retry: 3000")).toBe(true);
    expect(JSON.parse(/data: (.*)\n/.exec(text)![1]!)).toEqual(payload);
    ac.abort();
  });

  test("a quiet stream gets heartbeat comments, and closing it drops the listener", async () => {
    const hub = new EventHub();
    const { res, ac } = open(hub);
    expect(await readUntil(res, /: ping/)).toContain(": ping");
    ac.abort();
    await Bun.sleep(30);
    expect(hub.size).toBe(0);
    expect(hub.publish(payload)).toBe(0);
  });

  test("needs the token: 401 without it, 403 when none is configured; other paths and methods are not its", () => {
    const hub = new EventHub();
    expect(open(hub, "t", "").res.status).toBe(401);
    expect(open(hub, "t", "Bearer wrong").res.status).toBe(401);
    expect(open(hub, null).res.status).toBe(403);
    expect(hub.size).toBe(0);
    const other = new Request("http://x/api/panes");
    expect(handleEvents(other, new URL(other.url), srv, "t", hub)).toBeNull();
    const post = new Request("http://x/api/events", { method: "POST" });
    expect(handleEvents(post, new URL(post.url), srv, "t", hub)).toBeNull();
  });
});

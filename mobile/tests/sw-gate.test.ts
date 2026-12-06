import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The service worker is plain browser JS: run it against a stub `self`, fire a notification click, see what it did.
const SW = readFileSync(join(import.meta.dir, "../web/public/sw.js"), "utf8");

async function click(action: string, data: Record<string, unknown>, respond: () => Promise<Response>) {
  const handlers: Record<string, (e: unknown) => void> = {};
  const shown: { title: string; opts: Record<string, unknown> }[] = [];
  const fetched: { url: string; body: unknown }[] = [];
  const self = {
    addEventListener: (t: string, h: (e: unknown) => void) => (handlers[t] = h),
    registration: { showNotification: async (title: string, opts: Record<string, unknown>) => void shown.push({ title, opts }) },
    clients: { matchAll: async () => [], openWindow: async () => {} },
    skipWaiting() {},
    emPiCache: { classify: () => "other", refs: () => [], toDrop: () => [], stale: () => false }, // the cache helpers sw.js imports; unused by a click
  };
  const fetchStub = async (url: string, init?: { body?: string }) => (fetched.push({ url, body: init?.body ? JSON.parse(init.body) : null }), respond());
  new Function("self", "fetch", "caches", "URL", "importScripts", SW)(self, fetchStub, { open: async () => ({}), keys: async () => [], match: async () => undefined }, URL, () => {});
  let pending: Promise<unknown> = Promise.resolve();
  handlers.notificationclick!({
    action,
    notification: { close() {}, data, tag: "gate-g1", actions: [{ action: "gate:approve", title: "Approve" }] },
    waitUntil: (p: Promise<unknown>) => (pending = p),
  });
  await pending;
  return { shown, fetched };
}

describe("a button on a routine question's notification", () => {
  test("posts the option it names to that gate and says what happened", async () => {
    const r = await click("gate:approve", { gateId: "g1", view: "inbox" }, async () => Response.json({ ok: true }));
    expect(r.fetched).toEqual([{ url: "/api/gates/g1/answer", body: { selected: ["approve"] } }]);
    expect(r.shown[0]!.title).toBe("Answered: Approve.");
  });

  test("shows the server's reason when the answer is refused", async () => {
    const r = await click("gate:approve", { gateId: "g1" }, async () => Response.json({ ok: false, error: "gate already answered" }, { status: 409 }));
    expect(r.shown[0]!.title).toBe("gate already answered");
  });

  test("a gate id with an awkward character cannot change the path, and a tap without a button opens nothing to answer", async () => {
    const r = await click("gate:x", { gateId: "a/../b" }, async () => Response.json({ ok: true }));
    expect(r.fetched[0]!.url).toBe("/api/gates/a%2F..%2Fb/answer");
    const plain = await click("", { gateId: "g1", view: "inbox" }, async () => Response.json({ ok: true }));
    expect(plain.fetched).toEqual([]);
  });
});

describe("the Retry button of a failed routine's notification", () => {
  test("posts a retry for that routine and says what happened", async () => {
    const r = await click("routine:retry", { routine: "jira triage", view: "inbox" }, async () => Response.json({ ok: true }));
    expect(r.fetched).toEqual([{ url: "/api/routines/jira%20triage/retry", body: null }]);
    expect(r.shown[0]!.title).toBe("Retrying jira triage.");
  });

  test("shows the server's reason when the latest run did not fail", async () => {
    const r = await click("routine:retry", { routine: "r" }, async () => Response.json({ ok: false, error: "the latest run did not fail" }, { status: 409 }));
    expect(r.shown[0]!.title).toBe("the latest run did not fail");
  });
});

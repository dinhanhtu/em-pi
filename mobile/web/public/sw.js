importScripts("/sw-cache.js");
const { classify, refs, toDrop, stale } = self.emPiCache;
const SHELL = "em-pi-shell";
const DATA = "em-pi-data";
const WAIT_MS = 10000; // a saved copy beats a connection that hangs
const CACHED_AT = "x-em-pi-cached-at"; // the page reads this to say a screen is a saved copy

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(refreshShell().catch(() => {}));
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

// The dashboard answers 5xx for a plain failure, but 502-504 come from the tunnel or proxy when it cannot reach the server.
const down = (res) => res.status >= 502 && res.status <= 504;

// Keeps the app shell and the bundles it names, so the app opens with no connection. Public files, no sign-in needed.
async function refreshShell() {
  const res = await fetch("/index.html", { cache: "no-cache" });
  if (!res.ok) return;
  const html = await res.clone().text();
  const cache = await caches.open(SHELL);
  await cache.put("/index.html", res);
  const wanted = new Set(refs(html));
  for (const path of [...wanted]) {
    if (!path.endsWith(".css")) continue;
    const css = await fetch(path).then((r) => (r.ok ? r.text() : ""), () => "");
    for (const p of refs(css)) wanted.add(p);
  }
  for (const path of wanted) if (!(await cache.match(path))) await cache.add(path).catch(() => {});
  for (const req of await cache.keys()) if (stale([new URL(req.url).pathname], [...wanted]).length) await cache.delete(req);
}

async function navigate(req) {
  try {
    // Revalidated each time: the page names bundles by hash, so a copy the browser kept would hold back an update.
    const res = await fetch(req.url, { cache: "no-cache" });
    if (!down(res)) return res;
  } catch {}
  return (await caches.match("/index.html")) ?? Response.error();
}

async function staticFirst(req) {
  const hit = await caches.match(req, { cacheName: SHELL });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) (await caches.open(SHELL)).put(req, res.clone());
  return res;
}

async function savedAt(res) {
  const body = await res.blob();
  const headers = new Headers(res.headers);
  headers.set(CACHED_AT, String(Date.now()));
  return new Response(body, { status: res.status, headers });
}

async function trim(cache) {
  const entries = [];
  for (const req of await cache.keys()) {
    const res = await cache.match(req);
    entries.push({ key: req.url, at: Number(res?.headers.get(CACHED_AT)) || 0 });
  }
  for (const key of toDrop(entries, Date.now())) await cache.delete(key);
}

// History: the network first, so a screen is current whenever the server answers. A saved copy fills in when it does not.
async function dataFirst(req) {
  const cache = await caches.open(DATA);
  const saved = await cache.match(req);
  const fetched = fetch(req).then(async (res) => {
    if (res.status === 401) {
      await caches.delete(DATA); // a revoked or expired device keeps no history
      return res;
    }
    if (down(res)) throw new Error("down");
    if (res.ok) {
      await cache.put(req, await savedAt(res.clone()));
      await trim(cache);
    }
    return res;
  });
  if (!saved) return fetched;
  const timer = new Promise((resolve) => setTimeout(() => resolve(saved), WAIT_MS));
  try {
    return await Promise.race([fetched, timer]);
  } catch {
    return saved;
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    if (url.pathname === "/") {
      event.respondWith(navigate(req));
      event.waitUntil(refreshShell().catch(() => {}));
    }
    return;
  }
  const kind = classify(url.pathname, url.search);
  if (kind === "static") event.respondWith(staticFirst(req));
  else if (kind === "data") event.respondWith(dataFirst(req));
});

self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : { title: "em-pi", body: "" };
  event.waitUntil(
    self.registration.showNotification(data.title, { body: data.body, tag: data.tag, actions: data.actions, data: { paneId: data.paneId, view: data.view, approvalId: data.approvalId, gateId: data.gateId, routine: data.routine } }),
  );
});

// A Yes / No button: the server checks the question is still on screen before it sends the key, and the notification
// is replaced by what happened.
async function answer(paneId, choice, tag) {
  let note;
  try {
    const res = await fetch(`/api/panes/${encodeURIComponent(paneId)}/answer`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ answer: choice }) });
    const body = await res.json().catch(() => ({}));
    note = res.ok ? `Answered ${choice}.` : body.error || `Could not answer (${res.status}).`;
  } catch {
    note = "Could not reach the dashboard.";
  }
  await self.registration.showNotification(note, { tag, silent: true, data: { paneId } });
}

// An Approve / Deny button: the server only sends the key while the dialog on screen is the one this notification named.
async function decide(paneId, choice, id, tag) {
  let note;
  try {
    const res = await fetch(`/api/panes/${encodeURIComponent(paneId)}/approval`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, choice }) });
    const body = await res.json().catch(() => ({}));
    note = res.ok ? (choice === "approve" ? "Approved." : "Denied.") : body.error || `Could not answer (${res.status}).`;
  } catch {
    note = "Could not reach the dashboard.";
  }
  await self.registration.showNotification(note, { tag, silent: true, data: { paneId } });
}

// A button of a routine question: the answer is the option the button names, checked by the server like a tap in the Inbox.
async function answerGate(gateId, optionId, label, tag) {
  let note;
  try {
    const res = await fetch(`/api/gates/${encodeURIComponent(gateId)}/answer`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ selected: [optionId] }) });
    const body = await res.json().catch(() => ({}));
    note = res.ok ? `Answered: ${label || optionId}.` : body.error || `Could not answer (${res.status}).`;
  } catch {
    note = "Could not reach the dashboard.";
  }
  await self.registration.showNotification(note, { tag, silent: true, data: { view: "inbox" } });
}

// The Retry button of a failed routine: the server refuses when the latest run did not fail, e.g. it was already retried.
async function retryRoutine(name, tag) {
  let note;
  try {
    const res = await fetch(`/api/routines/${encodeURIComponent(name)}/retry`, { method: "POST" });
    const body = await res.json().catch(() => ({}));
    note = res.ok ? `Retrying ${name}.` : body.error || `Could not retry (${res.status}).`;
  } catch {
    note = "Could not reach the dashboard.";
  }
  await self.registration.showNotification(note, { tag, silent: true, data: { view: "inbox" } });
}

// The Reply box: the text goes to the agent as a message. On an approval the server turns it into "deny and steer", and
// refuses when the dialog it was written for is gone.
async function reply(paneId, text, id, tag) {
  let note;
  try {
    const res = await fetch(`/api/panes/${encodeURIComponent(paneId)}/reply`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(id ? { text, id } : { text }) });
    const body = await res.json().catch(() => ({}));
    note = res.ok ? "Sent." : body.error || `Could not send (${res.status}).`;
  } catch {
    note = "Could not reach the dashboard.";
  }
  await self.registration.showNotification(note, { tag, silent: true, data: { paneId } });
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const paneId = event.notification.data?.paneId;
  const view = event.notification.data?.view;
  // A browser that does not support reply boxes sends the click without text: that falls through and opens the pane.
  const gateId = event.notification.data?.gateId;
  if (gateId && typeof event.action === "string" && event.action.startsWith("gate:")) {
    const optionId = event.action.slice(5);
    const label = (event.notification.actions || []).find((a) => a.action === event.action)?.title;
    event.waitUntil(answerGate(gateId, optionId, label, event.notification.tag));
    return;
  }
  const routine = event.notification.data?.routine;
  if (routine && event.action === "routine:retry") {
    event.waitUntil(retryRoutine(routine, event.notification.tag));
    return;
  }
  if (paneId && event.action === "reply" && typeof event.reply === "string" && event.reply.trim()) {
    event.waitUntil(reply(paneId, event.reply.trim(), event.notification.data?.approvalId, event.notification.tag));
    return;
  }
  if (paneId && (event.action === "approve" || event.action === "deny")) {
    event.waitUntil(decide(paneId, event.action, event.notification.data?.approvalId, event.notification.tag));
    return;
  }
  if (paneId && (event.action === "yes" || event.action === "no")) {
    event.waitUntil(answer(paneId, event.action, event.notification.tag));
    return;
  }
  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      if (open.length > 0) {
        const client = open[0];
        await client.focus();
        if (paneId) client.postMessage({ type: "open-pane", paneId });
        else if (view === "stats" || view === "inbox" || view === "monitor") client.postMessage({ type: "open-view", view });
        return;
      }
      await self.clients.openWindow(paneId ? `/?pane=${encodeURIComponent(paneId)}` : view === "stats" ? "/?view=stats" : view === "inbox" ? "/?view=inbox" : view === "monitor" ? "/?view=monitor" : "/");
    })(),
  );
});

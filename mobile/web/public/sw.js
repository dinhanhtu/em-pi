self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : { title: "em-pi", body: "" };
  event.waitUntil(
    self.registration.showNotification(data.title, { body: data.body, tag: data.tag, actions: data.actions, data: { paneId: data.paneId, view: data.view, approvalId: data.approvalId } }),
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
        else if (view === "stats") client.postMessage({ type: "open-view", view });
        return;
      }
      await self.clients.openWindow(paneId ? `/?pane=${encodeURIComponent(paneId)}` : view === "stats" ? "/?view=stats" : "/");
    })(),
  );
});

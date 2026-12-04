self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : { title: "em-pi", body: "" };
  event.waitUntil(
    self.registration.showNotification(data.title, { body: data.body, tag: data.tag, actions: data.actions, data: { paneId: data.paneId } }),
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

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const paneId = event.notification.data?.paneId;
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
        return;
      }
      await self.clients.openWindow(paneId ? `/?pane=${encodeURIComponent(paneId)}` : "/");
    })(),
  );
});

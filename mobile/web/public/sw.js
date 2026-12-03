self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : { title: "em-pi", body: "" };
  event.waitUntil(
    self.registration.showNotification(data.title, { body: data.body, tag: data.tag, data: { paneId: data.paneId } }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const paneId = event.notification.data?.paneId;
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

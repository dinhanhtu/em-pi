const btn = document.getElementById("push-btn");
const msg = document.getElementById("push-msg");

const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function say(text) {
  msg.textContent = text ?? "";
  msg.classList.toggle("hidden", !text);
}

function keyBytes(b64) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function subscription() {
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

async function paint() {
  btn.textContent = (await subscription()) ? "Notify: on" : "Notify: off";
}

async function enable() {
  if ((await Notification.requestPermission()) !== "granted") {
    say("Notification permission was not granted.");
    return;
  }
  const { publicKey } = await (await fetch("/api/push/key")).json();
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(sub.toJSON()),
  });
  const body = await res.json();
  if (!body.ok) {
    await sub.unsubscribe();
    say(body.error);
  }
}

async function disable() {
  const sub = await subscription();
  if (!sub) return;
  await fetch("/api/push/unsubscribe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  });
  await sub.unsubscribe();
}

async function init() {
  if (!supported) {
    btn.textContent = "Notify: unsupported";
    btn.disabled = true;
    btn.classList.remove("hidden");
    say("Push needs a secure page; on iPhone/iPad add this page to the Home Screen first.");
    return;
  }
  await navigator.serviceWorker.register("/sw.js");
  btn.classList.remove("hidden");
  await paint();
  btn.addEventListener("click", async () => {
    say(null);
    try {
      (await subscription()) ? await disable() : await enable();
    } catch (err) {
      say(`Notifications failed: ${err.message}`);
    }
    await paint();
  });
}

init();

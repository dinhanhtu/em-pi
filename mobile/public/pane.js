const POLL_MS = 1500;
const KEYS = ["Enter", "Escape", "C-c", "Tab", "Up", "Down", "y", "n"];
const screenEl = document.getElementById("screen");
const msgEl = document.getElementById("pane-msg");
const form = document.getElementById("pane-send");
const textEl = document.getElementById("pane-text");
let current = null;
let timer = null;

const api = (action, init) => fetch(`/api/panes/${encodeURIComponent(current)}/${action}`, init).then((r) => r.json());
const post = (action, body) =>
  api(action, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

function setTitle(project, label) {
  const title = document.getElementById("pane-title");
  title.replaceChildren(project ?? current, Object.assign(document.createElement("small"), { textContent: label ?? "" }));
}

function showError(text) {
  msgEl.textContent = text ?? "";
  msgEl.classList.toggle("hidden", !text);
}

async function refresh() {
  if (!current) return;
  try {
    const body = await api("screen?lines=80");
    if (!body.ok) {
      showError(body.error);
      return;
    }
    showError(null);
    setTitle(body.project, body.label);
    const pinned = screenEl.scrollHeight - screenEl.scrollTop - screenEl.clientHeight < 40;
    screenEl.textContent = body.lines;
    if (pinned) screenEl.scrollTop = screenEl.scrollHeight;
    form.classList.toggle("hidden", !body.interactive);
  } catch {
    // transient network error; keep the last screen
  }
}

async function act(promise) {
  const body = await promise;
  if (!body.ok) showError(body.error);
  else await refresh();
}

window.openPane = (pane) => {
  current = typeof pane === "string" ? pane : pane.paneId;
  const cwd = typeof pane === "string" ? null : pane.cwd;
  setTitle(cwd && cwd.split("/").filter(Boolean).pop(), typeof pane === "string" ? "" : pane.target);
  screenEl.textContent = "";
  showError(null);
  window.showView("pane");
  clearInterval(timer);
  timer = setInterval(refresh, POLL_MS);
  refresh();
};

function close() {
  clearInterval(timer);
  current = null;
  window.showView("panes");
}

document.getElementById("pane-back").addEventListener("click", close);
document.getElementById("pane-transcript").addEventListener("click", async () => {
  const body = await api("session");
  if (!body.ok) showError(body.error);
  else window.openSession(body.id);
});
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = textEl.value;
  if (!text) return;
  textEl.value = "";
  act(post("send", { text }));
});
const keysEl = document.getElementById("pane-keys");
for (const key of KEYS) {
  const b = Object.assign(document.createElement("button"), { textContent: key });
  b.addEventListener("click", () => act(post("key", { key })));
  keysEl.append(b);
}

const deep = new URLSearchParams(location.search).get("pane");
if (deep) window.openPane(deep);
navigator.serviceWorker?.addEventListener("message", (e) => {
  if (e.data?.type === "open-pane" && e.data.paneId) window.openPane(e.data.paneId);
});

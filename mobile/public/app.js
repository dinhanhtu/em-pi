const POLL_MS = 3000;
const panesEl = document.getElementById("panes");
const clockEl = document.getElementById("clock");
const pending = new Set(); // paneIds with an in-flight action, to disable their buttons

function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (k === "text") node.textContent = v;
    else node.setAttribute(k, v);
  }
  for (const child of children) if (child) node.append(child);
  return node;
}

const projectOf = (cwd) => cwd.split("/").filter(Boolean).pop() || cwd;

function paneCard(pane) {
  const badges = el(
    "div",
    { class: "badges" },
    pane.isOmp ? el("span", { class: "badge omp", text: pane.nested ? "omp (nvim)" : "omp" }) : null,
    pane.agent && !pane.isOmp ? el("span", { class: "badge omp", text: pane.agent }) : null,
    pane.agent ? el("span", { class: `badge ${pane.busy ? "busy" : "idle"}`, text: pane.busy ? "busy" : "idle" }) : null,
    pane.focused ? el("span", { class: "badge", text: "focused" }) : null,
  );

  const header = el(
    "div",
    { class: "row" },
    el("span", { class: "proj", text: projectOf(pane.cwd) }),
    badges,
  );

  const card = el(
    "div",
    { class: `card${pane.isOmp ? " omp" : ""}` },
    header,
    el("div", { class: "cwd", text: `${pane.target} · ${pane.command} · ${pane.cwd}` }),
    el("pre", { class: "preview", text: pane.preview || "(no output)" }),
  );

  if (pane.agent) {
    const open = el("div", { class: "actions" });
    open.append(button("Open", "primary", false, () => window.openPane(pane)));
    card.append(open);
  }

  if (pane.isOmp) {
    const busy = pending.has(pane.paneId);
    const actions = el("div", { class: "actions" });
    actions.append(
      button("Connect", "primary", busy, () => runAction(pane.paneId, "collab")),
      button("View only", null, busy, () => runAction(pane.paneId, "collab-view")),
      button("Stop", "danger", busy, () => runAction(pane.paneId, "collab-stop")),
    );
    card.append(actions);

    if (pane.collabLink) {
      const box = el("div", { class: "link-box" });
      box.append(
        el("a", { class: "btn primary", href: pane.collabLink, target: "_blank", rel: "noopener", text: "Open session →" }),
        button("Copy link", null, false, () => navigator.clipboard.writeText(pane.collabLink)),
      );
      card.append(box);
    }
  }

  return card;
}

function button(label, variant, disabled, onClick) {
  const b = el("button", { class: variant ?? "", text: label });
  if (disabled) b.disabled = true;
  b.addEventListener("click", onClick);
  return b;
}

async function runAction(paneId, mode) {
  pending.add(paneId);
  render(lastPanes);
  try {
    const res = await fetch(`/api/panes/${encodeURIComponent(paneId)}/${mode}`, { method: "POST" });
    const body = await res.json();
    if (!body.ok) alert(body.error ?? "Action failed.");
  } catch (err) {
    alert(`Request failed: ${err.message}`);
  } finally {
    pending.delete(paneId);
    await refresh();
  }
}

let lastPanes = [];

function render(panes) {
  lastPanes = panes;
  panesEl.classList.toggle("empty", panes.length === 0);
  if (panes.length === 0) {
    panesEl.textContent = "No tmux panes found.";
    return;
  }
  panesEl.replaceChildren(...panes.map(paneCard));
  clockEl.textContent = new Date().toLocaleTimeString();
}

async function refresh() {
  try {
    const res = await fetch("/api/panes");
    if (res.status === 401) {
      location.reload();
      return;
    }
    render(await res.json());
  } catch {
    // transient network hiccup (e.g. tunnel reconnecting); keep last render
  }
}

window.showView = (name) => {
  for (const v of ["panes", "tasks", "sessions", "transcript", "pane"]) {
    document.getElementById(`view-${v}`).classList.toggle("hidden", v !== name);
  }
  document.getElementById("tab-panes").classList.toggle("active", name === "panes");
  document.getElementById("tab-tasks").classList.toggle("active", name === "tasks");
  document.getElementById("tab-sessions").classList.toggle("active", name === "sessions");
};
document.getElementById("tab-panes").addEventListener("click", () => window.showView("panes"));
document.getElementById("tab-tasks").addEventListener("click", () => window.showView("tasks"));
document.getElementById("tab-sessions").addEventListener("click", () => window.showView("sessions"));

refresh();
setInterval(refresh, POLL_MS);

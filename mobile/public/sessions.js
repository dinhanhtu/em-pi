const listEl = document.getElementById("sessions");
const trList = document.getElementById("tr-list");
const trMsg = document.getElementById("tr-msg");
const moreBtn = document.getElementById("tr-more");
let current = null;
let cursor = null;

const when = (ms) => new Date(ms).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
const mb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function make(tag, props, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
}

function card(s) {
  const c = make("div", { className: "card sess" },
    make("div", { className: "row" }, make("span", { className: "proj", textContent: s.project }), make("span", { className: "badge", textContent: mb(s.size) })),
    make("div", { className: "title", textContent: s.title }),
    make("div", { className: "meta", textContent: `${when(s.updated)} · ${s.cwd}` }),
  );
  c.addEventListener("click", () => window.openSession(s.id));
  return c;
}

async function loadList() {
  listEl.className = "empty";
  listEl.textContent = "Loading sessions…";
  try {
    const body = await (await fetch("/api/sessions?limit=60")).json();
    if (!body.ok) throw new Error(body.error);
    listEl.className = "";
    listEl.replaceChildren(...body.sessions.map(card));
  } catch (err) {
    listEl.className = "err";
    listEl.textContent = `Could not load sessions: ${err.message}`;
  }
}

function bubble(e) {
  const stamp = make("time", { textContent: when(Date.parse(e.ts)) });
  const text = e.truncated ? `${e.text}\n… (truncated)` : e.text;
  if (e.kind === "result") {
    const label = `${e.tool ?? "result"}${e.text.startsWith("error:") ? " (error)" : ""}`;
    return make("details", { className: "msg result" }, make("summary", { textContent: label }), make("pre", { textContent: text }));
  }
  if (e.kind === "marker") return make("div", { className: "msg marker", textContent: `— ${e.text} —` });
  if (e.kind === "tool") return make("div", { className: "msg tool", textContent: text });
  return make("div", { className: `msg ${e.kind}` }, text, stamp);
}

async function fetchPage(before) {
  const q = new URLSearchParams({ limit: "40" });
  if (before != null) q.set("before", String(before));
  const body = await (await fetch(`/api/sessions/${current}?${q}`)).json();
  if (!body.ok) throw new Error(body.error);
  return body;
}

function setMore() {
  moreBtn.classList.toggle("hidden", cursor === null);
}

async function load(reset) {
  trMsg.classList.add("hidden");
  try {
    const body = await fetchPage(reset ? null : cursor);
    document.getElementById("tr-title").replaceChildren(body.project, make("small", { textContent: body.title }));
    cursor = body.cursor;
    const items = body.entries.map(bubble);
    if (reset) {
      trList.replaceChildren(...items);
      window.scrollTo(0, document.body.scrollHeight);
    } else {
      const before = document.body.scrollHeight;
      trList.prepend(...items);
      window.scrollTo(0, window.scrollY + document.body.scrollHeight - before);
    }
    setMore();
  } catch (err) {
    trMsg.textContent = `Could not load transcript: ${err.message}`;
    trMsg.classList.remove("hidden");
  }
}

window.openSession = (id) => {
  current = id;
  cursor = null;
  trList.replaceChildren();
  window.showView("transcript");
  load(true);
};

document.getElementById("tab-sessions").addEventListener("click", loadList);
document.getElementById("tr-back").addEventListener("click", () => window.showView("sessions"));
moreBtn.addEventListener("click", () => load(false));
document.getElementById("tr-refresh").addEventListener("click", () => load(true));

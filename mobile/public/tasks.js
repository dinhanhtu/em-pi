const listEl = document.getElementById("tasks");
const statusEl = document.getElementById("task-status");

function group(tasks) {
  const byFeature = new Map();
  for (const t of tasks) {
    if (!byFeature.has(t.feature_slug)) byFeature.set(t.feature_slug, []);
    byFeature.get(t.feature_slug).push(t);
  }
  return byFeature;
}

function row(t) {
  const r = document.createElement("div");
  r.className = "task";
  const id = Object.assign(document.createElement("span"), { className: "id", textContent: t.task_id });
  const desc = Object.assign(document.createElement("span"), { className: "desc", textContent: t.description });
  const st = Object.assign(document.createElement("span"), { className: `badge st-${t.status}`, textContent: t.status });
  r.append(id, desc, st);
  return r;
}

async function load() {
  listEl.className = "empty";
  listEl.textContent = "Loading tasks…";
  try {
    const res = await fetch(`/api/em/tasks?status=${encodeURIComponent(statusEl.value)}`);
    const body = await res.json();
    if (!body.ok) throw new Error(body.error);
    if (body.tasks.length === 0) {
      listEl.textContent = "No tasks.";
      return;
    }
    listEl.className = "";
    listEl.replaceChildren(
      ...[...group(body.tasks)].flatMap(([feature, items]) => {
        const h = Object.assign(document.createElement("div"), { className: "feature", textContent: `${feature} (${items.length})` });
        return [h, ...items.map(row)];
      }),
    );
  } catch (err) {
    listEl.className = "err";
    listEl.textContent = `Could not load tasks: ${err.message}`;
  }
}

statusEl.addEventListener("change", load);
document.getElementById("tab-tasks").addEventListener("click", load);

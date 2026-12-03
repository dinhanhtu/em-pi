import { useState } from "react";
import { usePoll } from "../hooks.ts";
import { go } from "../router.ts";
import type { Task } from "../types.ts";
import { AgentTotals } from "../ui/AgentTotals.tsx";

const STATUSES = ["todo", "in-progress", "blocked", "failed", "done", "all"] as const;

export function Tasks() {
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("todo");
  const list = usePoll<{ tasks: Task[] }>(`/api/em/tasks?status=${status}`);
  const groups = new Map<string, Task[]>();
  for (const t of list.data?.tasks ?? []) groups.set(t.feature_slug, [...(groups.get(t.feature_slug) ?? []), t]);

  return (
    <>
      <div className="section-label">Agent usage today</div>
      <AgentTotals range="today" onSelect={() => go("#/stats")} />
      <div className="toolbar chips" role="group" aria-label="Task status">
        {STATUSES.map((s) => (
          <button key={s} className="chip-btn" aria-pressed={status === s} onClick={() => setStatus(s)}>{s}</button>
        ))}
      </div>
      {list.error && <div className="error">Could not load tasks: {list.error}</div>}
      {list.loading && !list.data && <div className="notice">Loading tasks…</div>}
      {list.data && groups.size === 0 && <div className="notice">No tasks.</div>}
      {[...groups].map(([feature, tasks]) => (
        <details className="feature" key={feature}>
          <summary>{feature} <span className="chip">{tasks.length}</span></summary>
          {tasks.map((t) => (
            <div className="task" key={t.task_id}>
              <span className="id">{t.task_id}</span>
              <span className="desc">{t.description}</span>
              <span className="chip">{t.status}</span>
            </div>
          ))}
        </details>
      ))}
    </>
  );
}

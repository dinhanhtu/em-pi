import { useState } from "react";
import { usePoll, useStoredChoice, useStoredText } from "../hooks.ts";
import { useKept } from "../visitState.ts";
import { filterTasks } from "../logic.ts";
import { go } from "../router.ts";
import type { Task } from "../types.ts";
import { UsageToday } from "../ui/AgentTotals.tsx";
import { TaskRow } from "../ui/TaskRow.tsx";
import { SearchField } from "../ui/SearchField.tsx";

const STATUSES = ["todo", "in-progress", "blocked", "failed", "done", "all"] as const;

interface TaskList {
  project: string;
  projects: string[];
  tasks: Task[];
  failed: string[];
}

export function Tasks() {
  const [status, setStatus] = useStoredChoice("tasks-status", STATUSES, "todo");
  const [query, setQuery] = useKept("tasks.query", "");
  const [asked, setProject] = useStoredText("tasks-project", "");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const list = usePoll<TaskList>(`/api/em/tasks?status=${status}&project=${encodeURIComponent(asked)}`);
  const projects = list.data?.projects ?? [];
  const project = list.data?.project ?? asked; // the server's answer: a project that no longer exists falls back to the first
  // project, then feature, so "all projects" reads as one list per project.
  const groups = new Map<string, Map<string, Task[]>>();
  const shown = filterTasks(list.data?.tasks ?? [], query);
  const filtering = query.trim() !== "";
  for (const t of shown) {
    const features = groups.get(t.project ?? "") ?? new Map<string, Task[]>();
    features.set(t.feature_slug, [...(features.get(t.feature_slug) ?? []), t]);
    groups.set(t.project ?? "", features);
  }

  const filterLabel = projects.length > 1 ? `${status} \u00b7 ${project === "all" ? "All projects" : project}` : status;

  return (
    <>
      <UsageToday onOpen={() => go("#/stats")} />
      <div className="toolbar chips" role="group" aria-label="Task filters">
        {/* Shut it is one chip naming the status and project; a tap lists them, and picking one shuts it. */}
        {filtersOpen ? (
          <>
            {projects.length > 1 && (
              <label className="project-pick">
                <span>Project</span>
                <select value={project} onChange={(e) => { setProject(e.target.value); setFiltersOpen(false); }}>
                  <option value="all">All projects</option>
                  {projects.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </label>
            )}
            {STATUSES.map((s) => (
              <button key={s} className="chip-btn" aria-pressed={status === s} onClick={() => { setStatus(s); setFiltersOpen(false); }}>{s}</button>
            ))}
            <button className="chip-btn" aria-label="Hide the filters" onClick={() => setFiltersOpen(false)}>{"\u00d7"}</button>
          </>
        ) : (
          <button className="chip-btn" aria-expanded={false} aria-label={`Task filters: ${filterLabel}`} onClick={() => setFiltersOpen(true)}>{filterLabel} {"\u25be"}</button>
        )}
      </div>
      {list.data && list.data.failed.length > 0 && <div className="error">Could not read the tasks of {list.data.failed.join(", ")}.</div>}
      <div className="find-bar">
        <SearchField
          type="search"
          value={query}
          placeholder="Search tasks"
          aria-label="Search tasks"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          onValue={setQuery} count={shown.length} storeKey="search-recent:tasks" names={() => (list.data?.tasks ?? []).flatMap((x) => [x.feature_slug, x.task_id, x.description])}
          onKeyDown={(e) => e.key === "Escape" && setQuery("")}
        />
        {filtering && list.data && <span className="select-hint">{shown.length} of {list.data.tasks.length}</span>}
      </div>
      {list.error && <div className="error">Could not load tasks: {list.error}</div>}
      {list.loading && !list.data && <div className="notice">Loading tasks…</div>}
      {list.data && groups.size === 0 && (
        <div className="notice">
          {filtering ? `No ${status === "all" ? "" : `${status} `}task matches.` : "No tasks."}
          {filtering && (
            <div className="toolbar chips" style={{ justifyContent: "center", marginTop: 8, marginBottom: 0 }}>
              {status !== "all" && <button type="button" className="chip-btn" onClick={() => setStatus("all")}>Search all statuses</button>}
              {project !== "all" && projects.length > 1 && <button type="button" className="chip-btn" onClick={() => setProject("all")}>All projects</button>}
              <button type="button" className="chip-btn" onClick={() => setQuery("")}>Clear search</button>
            </div>
          )}
        </div>
      )}
      {[...groups].map(([name, features]) => (
        <div key={name}>
          {name && <div className="section-label">{name}</div>}
          {[...features].map(([feature, tasks]) => (
            <details className="feature" key={`${feature}${filtering}`} open={filtering}>
              <summary data-track="Task feature">{feature} <span className="chip">{tasks.length}</span></summary>
              {tasks.map((t) => <TaskRow key={t.task_id} task={t} project={t.project ?? list.data?.project ?? ""} onChanged={list.reload} />)}
            </details>
          ))}
        </div>
      ))}
    </>
  );
}

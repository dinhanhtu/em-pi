import { useState } from "react";
import { post } from "../api.ts";
import { usePoll } from "../hooks.ts";
import { agentTargets, paneTitle, taskPrompt } from "../logic.ts";
import { go, paneHash } from "../router.ts";
import type { Pane, Task } from "../types.ts";
import { ActivityStrip } from "./ActivityStrip.tsx";
import { TaskDetailView } from "./TaskDetailView.tsx";

const SETTABLE = ["todo", "in-progress", "done", "blocked", "failed"] as const;

/** What a tapped task offers: set its status, or hand it to a running agent. */
function TaskActions({ task, project, onChanged }: { task: Task; project: string; onChanged: () => void }) {
  const panes = usePoll<Pane[]>("/api/panes");
  const targets = agentTargets(panes.data ?? [], project);
  const [pick, setPick] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const target = targets.find((p) => p.paneId === pick) ?? targets[0];

  const run = async (what: string, action: () => Promise<unknown>, openedPane: string | null = null) => {
    setNote(null);
    setSentTo(null);
    try {
      await action();
      setNote(what);
      setSentTo(openedPane);
    } catch (err) {
      setNote(`Failed: ${(err as Error).message}`);
    }
  };

  return (
    <div className="task-actions">
      <div className="toolbar chips" role="group" aria-label="Set status">
        {SETTABLE.map((s) => (
          <button
            key={s}
            className="chip-btn"
            data-track="Set task status"
            aria-pressed={task.status === s}
            disabled={task.status === s}
            onClick={() => void run(`Set to ${s}.`, async () => { await post("/api/em/tasks/status", { project, id: task.task_id, status: s }); onChanged(); })}
          >{s}</button>
        ))}
      </div>
      {targets.length === 0 ? (
        <div className="notice">{panes.data ? "No agent is running to send this to." : "Looking for agents…"}</div>
      ) : (
        <div className="send-to">
          <select aria-label="Agent to send to" value={target?.paneId ?? ""} onChange={(e) => setPick(e.target.value)}>
            {targets.map((p) => <option key={p.paneId} value={p.paneId}>{paneTitle(p)} · {p.agent} · {p.status}</option>)}
          </select>
          <button
            disabled={!target}
            onClick={() => target && void run(`Sent to ${paneTitle(target)}.`, () => post(`/api/panes/${encodeURIComponent(target.paneId)}/send`, { text: taskPrompt(task, project) }), target.paneId)}
          >Send to agent</button>
        </div>
      )}
      {/* Whether that agent is free to take it: what it did lately and what it runs now. */}
      {target && <ActivityStrip pane={target} />}
      {note && (sentTo ? (
        <div className="task-sent" role="status">
          <span>{note}</span>
          <button className="chip-btn" onClick={() => go(paneHash(sentTo))}>Open pane</button>
        </div>
      ) : (
        <div className={note.startsWith("Failed") ? "error" : "notice"} role="status">{note}</div>
      ))}
    </div>
  );
}

export function TaskRow({ task, project, onChanged }: { task: Task; project: string; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="task-wrap">
      <button className="task" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="id">{task.task_id}</span>
        <span className="desc">{task.description}</span>
        <span className="chip" data-status={task.status}>{task.status}</span>
      </button>
      {open && <TaskActions task={task} project={project} onChanged={onChanged} />}
      {open && <TaskDetailView project={project} id={task.task_id} />}
    </div>
  );
}

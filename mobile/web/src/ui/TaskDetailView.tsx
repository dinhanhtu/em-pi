import { useState } from "react";
import { post } from "../api.ts";
import { usePoll } from "../hooks.ts";
import { taskFacts } from "../logic.ts";
import type { TaskDetail } from "../types.ts";
import { CopyButton } from "./CopyButton.tsx";
import { GhostTextarea } from "./GhostTextarea.tsx";

/** What the board knows about one task, and a box to add a note to it. */
export function TaskDetailView({ project, id }: { project: string; id: string }) {
  const detail = usePoll<{ task: TaskDetail }>(`/api/em/tasks/detail?project=${encodeURIComponent(project)}&id=${encodeURIComponent(id)}`);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const add = async () => {
    setBusy(true);
    setError(null);
    try {
      await post("/api/em/tasks/note", { project, id, note });
      setNote("");
      detail.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const task = detail.data?.task;
  return (
    <div className="task-detail">
      {detail.error && <div className="error" role="alert">{detail.error}</div>}
      {!task && !detail.error && <div className="notice">Loading…</div>}
      {task && (
        <>
          <dl className="facts">
            {taskFacts(task).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          <div className="task-notes">{task.notes ?? "No notes yet."}</div>
          {task.notes && (
            <div className="actions">
              <CopyButton text={() => task.notes!} onError={setError} />
            </div>
          )}
        </>
      )}
      <div className="send-to">
        <GhostTextarea aria-label="Add a note" placeholder="Add a note" rows={2} maxLength={2000} value={note} onValue={setNote} />
        <button disabled={busy || !note.trim()} onClick={() => void add()}>Add</button>
      </div>
      {error && <div className="error" role="alert">{error}</div>}
    </div>
  );
}

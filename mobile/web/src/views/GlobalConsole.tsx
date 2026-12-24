import { usePoll, useRecent } from "../hooks.ts";
import { orderProjects } from "../projectOrder.ts";
import { go } from "../router.ts";
import { backTabHash } from "../tabMemory.ts";
import type { Project } from "../types.ts";
import { BackIcon } from "../ui/icons.tsx";
import { ConsoleView } from "./ConsoleView.tsx";

const LAST_KEY = "em-pi.global-console.project";

/** The Console from anywhere: the folder is a project picked here (the last one is kept), so no pane has to be open. */
export function GlobalConsole() {
  const list = usePoll<{ projects: Project[] }>("/api/projects");
  const [last, remember] = useRecent(LAST_KEY);
  const names = orderProjects(list.data?.projects ?? [], last).map((o) => o.project.name);
  const project = names.find((n) => n === last[0]) ?? names[0];
  if (project === undefined) {
    return (
      <div className="pane">
        <header className="topbar">
          <button className="icon-btn" aria-label="Back" onClick={() => (history.length > 1 ? history.back() : go(backTabHash()))}><BackIcon /></button>
          <h1>Console</h1>
        </header>
        <div className={list.error ? "error" : "notice"} role={list.error ? "alert" : undefined}>{list.error ?? (list.data ? "No project folders to run commands in." : "Loading projects…")}</div>
      </div>
    );
  }
  const picker = (
    <label className="console-project">
      <span>Project</span>
      <select value={project} onChange={(e) => remember(e.target.value)}>
        {names.map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
    </label>
  );
  return <ConsoleView key={project} project={project} above={picker} />;
}

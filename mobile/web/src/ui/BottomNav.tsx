import type { Route } from "../types.ts";
import { PanesIcon, SessionsIcon, StatsIcon, TasksIcon } from "./icons.tsx";

interface Props {
  route: Route;
  attention: number;
}

export function BottomNav({ route, attention }: Props) {
  const on = (name: string) => (route.name === name || (name === "sessions" && route.name === "session") ? "page" : undefined);
  return (
    <nav className="bottom-nav" aria-label="Main">
      <a href="#/panes" aria-current={on("panes")}>
        <PanesIcon />
        Panes
        {attention > 0 && <span className="count" aria-label={`${attention} need you`}>{attention}</span>}
      </a>
      <a href="#/sessions" aria-current={on("sessions")}>
        <SessionsIcon />
        Sessions
      </a>
      <a href="#/tasks" aria-current={on("tasks")}>
        <TasksIcon />
        Tasks
      </a>
      <a href="#/stats" aria-current={on("stats")}>
        <StatsIcon />
        Stats
      </a>
    </nav>
  );
}

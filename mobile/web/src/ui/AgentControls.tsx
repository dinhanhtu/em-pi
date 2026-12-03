import { go } from "../router.ts";

type Action = "new" | "resume" | "restart" | "close";

const ASK: Record<Action, (agent: string) => string> = {
  new: (a) => `Start a new ${a} session in this pane? The running one is stopped.`,
  resume: (a) => `Stop ${a} and resume the last session in this directory?`,
  restart: (a) => `Restart ${a}? The running one is stopped and started again with the same command line.`,
  close: (a) => `Close ${a}? It is stopped.`,
};

/** Replace the agent in this pane with a new or the last session, restart it, or close it. Each ends the running agent, so each asks first. */
export function AgentControls({ agent, onAct }: { agent: string; onAct: (path: Action) => Promise<{ paneClosed?: boolean } | undefined> }) {
  const run = async (path: Action) => {
    if (!window.confirm(ASK[path](agent))) return;
    const done = await onAct(path);
    if (done?.paneClosed) go("#/panes");
  };
  return (
    <details className="agent-menu">
      <summary>Session</summary>
      <div className="agent-menu-grid">
        <button onClick={() => void run("new")}>New session</button>
        <button onClick={() => void run("resume")}>Resume last</button>
        <button onClick={() => void run("restart")}>Restart</button>
        <button className="danger" onClick={() => void run("close")}>Close</button>
      </div>
    </details>
  );
}

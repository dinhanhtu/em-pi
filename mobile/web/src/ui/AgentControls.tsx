import { AGENT_ASK, type AgentAction } from "../agentAsk.ts";
import { go } from "../router.ts";
import { useAsk } from "./AskBox.tsx";

type Action = AgentAction;

/** The fixed name of each action, for the ask box's label and the usage log. */
const ACT: Record<Action, string> = {
  new: "start a new session",
  resume: "resume the last session",
  restart: "restart the agent",
  close: "close the agent",
};

/** `closeOnly` is a Rex pane: the server can end its block but not start the agent again.
 * Replace the agent in this pane with a new or the last session, restart it, or close it. Each ends the running agent, so each asks first. */
export function AgentControls({ agent, closeOnly, onAct, onDone }: { agent: string; closeOnly?: boolean; onAct: (path: Action) => Promise<{ paneClosed?: boolean } | undefined>; onDone?: () => void }) {
  const { ask, node } = useAsk();
  const run = async (path: Action) => {
    if (!(await ask(AGENT_ASK[path](agent), ACT[path]))) return;
    const done = await onAct(path);
    if (done?.paneClosed) go("#/panes");
    onDone?.();
  };
  return (
    <details className="agent-menu" onToggle={(e) => { if (!e.currentTarget.open) onDone?.(); }}>
      <summary>Session</summary>
      <div className="agent-menu-grid">
        {!closeOnly && (
          <>
            <button onClick={() => void run("new")}>New session</button>
            <button onClick={() => void run("resume")}>Resume last</button>
            <button onClick={() => void run("restart")}>Restart</button>
          </>
        )}
        <button className="danger" onClick={() => void run("close")}>Close</button>
      </div>
      {node}
    </details>
  );
}

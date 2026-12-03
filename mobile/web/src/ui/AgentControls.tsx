import { go } from "../router.ts";

/** Restart or close the agent in this pane. Both end the running agent, so each asks first. */
export function AgentControls({ agent, onAct }: { agent: string; onAct: (path: "restart" | "close") => Promise<{ paneClosed?: boolean } | undefined> }) {
  const run = async (path: "restart" | "close") => {
    const ask = path === "restart" ? `Restart ${agent}? The running one is stopped and started again with the same command line.` : `Close ${agent}? It is stopped.`;
    if (!window.confirm(ask)) return;
    const done = await onAct(path);
    if (done?.paneClosed) go("#/panes");
  };
  return (
    <>
      <button onClick={() => void run("restart")}>Restart</button>
      <button className="danger" onClick={() => void run("close")}>Close</button>
    </>
  );
}

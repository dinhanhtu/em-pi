// What the phone and the text client ask before ending a pane's running agent. One wording for both clients.

export type AgentAction = "new" | "resume" | "restart" | "close";

export const AGENT_ASK: Record<AgentAction, (agent: string) => string> = {
  new: (a) => `Start a new ${a} session in this pane? The running one is stopped.`,
  resume: (a) => `Stop ${a} and resume the last session in this directory?`,
  restart: (a) => `Restart ${a}? The running one is stopped and started again with the same command line.`,
  close: (a) => `Close ${a}? It is stopped.`,
};

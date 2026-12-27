import { STATUS_LABEL } from "../logic.ts";
import type { Status } from "../types.ts";

export const StatusChip = ({ status }: { status: Status }) => (
  <span className={`chip ${status}`}>
    <span className="dot" />
    {STATUS_LABEL[status]}
  </span>
);

export const AgentChip = ({ agent, nested }: { agent: string; nested?: boolean }) => (
  <span className="chip agent" data-agent={agent}>{nested ? `${agent} · nvim` : agent}</span>
);

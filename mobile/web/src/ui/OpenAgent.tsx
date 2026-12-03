import { useState } from "react";

const AGENTS = ["omp", "agy", "claude"] as const;

/** Start an agent in a pane that has none: typed into a shell, or in a toggleterm float inside nvim. Always with full permissions. */
export function OpenAgent({ where, onOpen }: { where: "shell" | "nvim"; onOpen: (agent: string) => Promise<unknown> }) {
  const [busy, setBusy] = useState<string | null>(null);
  const open = async (agent: string) => {
    setBusy(agent);
    try {
      await onOpen(agent);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="open-agent">
      <p>No agent here. Open one with full permissions {where === "nvim" ? "in a toggleterm float" : "in this terminal"}:</p>
      <div className="open-agent-row">
        {AGENTS.map((a) => (
          <button key={a} className="primary" disabled={busy !== null} onClick={() => void open(a)}>{busy === a ? "Opening…" : a}</button>
        ))}
      </div>
    </div>
  );
}

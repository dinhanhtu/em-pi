import { useState } from "react";
import { ModelField } from "./ModelField.tsx";

const AGENTS = ["omp", "agy", "claude"] as const;

/** Start an agent in a pane that has none: typed into a shell, or in a toggleterm float inside nvim. Always with full permissions, and the model typed above when there is one. */
export function OpenAgent({ where, onOpen }: { where: "shell" | "nvim"; onOpen: (agent: string, model: string | null) => Promise<unknown> }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [model, setModel] = useState("");
  const open = async (agent: string) => {
    setBusy(agent);
    try {
      await onOpen(agent, model.trim() || null);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="open-agent">
      <p>No agent here. Open one with full permissions {where === "nvim" ? "in a toggleterm float" : "in this terminal"}:</p>
      <ModelField label="Model (optional)" placeholder="the agent's own default" value={model} onChange={setModel} disabled={busy !== null} hint="omp takes a listed name (qwen, glm and deepseek are on the Alibaba Token Plan); claude takes sonnet, opus or haiku; agy its gemini names." />
      <div className="open-agent-row">
        {AGENTS.map((a) => (
          <button key={a} className="primary" disabled={busy !== null} onClick={() => void open(a)}>{busy === a ? "Opening…" : a}</button>
        ))}
      </div>
    </div>
  );
}

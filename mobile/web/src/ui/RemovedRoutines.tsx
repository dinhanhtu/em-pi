import { useState } from "react";
import { post } from "../api.ts";
import { fileName } from "../routineLogic.ts";

/** Routines taken off with *Remove*: each can be put back. */
export function RemovedRoutines({ files, onRestored }: { files: string[]; onRestored: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const restore = async (file: string) => {
    setBusy(file);
    setError(null);
    try {
      await post("/api/routines/restore", { file });
      onRestored();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <details className="run-steps">
      <summary>Removed ({files.length})</summary>
      {files.map((f) => (
        <div key={f} className="actions">
          <span className="sub">{fileName(f).replace(/\.deleted$/, "")}</span>
          <button disabled={busy !== null} onClick={() => void restore(f)} style={{ minHeight: 44 }}>Restore</button>
        </div>
      ))}
      {error && <div className="error" role="alert">{error}</div>}
    </details>
  );
}

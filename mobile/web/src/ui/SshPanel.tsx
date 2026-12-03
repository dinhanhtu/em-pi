import { useState } from "react";
import { get } from "../api.ts";

interface Ssh {
  command: string;
  uri: string;
  host: string;
}

/** The ssh command that attaches to this pane, to copy into any terminal or open in an SSH app. */
export function SshPanel({ paneId }: { paneId: string }) {
  const [info, setInfo] = useState<Ssh | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = (open: boolean) => {
    if (!open || info) return;
    get<Ssh>(`/api/panes/${encodeURIComponent(paneId)}/ssh`).then(setInfo, (err: Error) => setError(err.message));
  };
  const copy = async () => {
    if (!info) return;
    await navigator.clipboard.writeText(info.command);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <details className="ssh-panel" onToggle={(e) => load((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>SSH</summary>
      {error && <div className="error" role="alert">{error}</div>}
      {info && (
        <>
          <pre>{info.command}</pre>
          <div className="ssh-actions">
            <button onClick={copy}>{copied ? "Copied" : "Copy command"}</button>
            <a className="button" href={info.uri}>Open SSH app</a>
          </div>
          <div className="sub">Reaches {info.host}; the phone needs a route to it (Tailscale). Opening the app lands at the host: paste the command to attach.</div>
        </>
      )}
    </details>
  );
}

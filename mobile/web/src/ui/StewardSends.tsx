import { useState } from "react";
import { post } from "../api.ts";
import type { Send } from "./useSteward.ts";

type Outcome = "sent" | "dismissed" | string; // a string is the reason it was not sent

/** What the steward proposes to tell an agent, one card each: it is typed into that pane only when Send is tapped. */
export function StewardSends({ sends }: { sends: Send[] }) {
  const [done, setDone] = useState<Record<string, Outcome>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const send = async (s: Send) => {
    setBusy(s.paneId);
    try {
      await post(`/api/panes/${encodeURIComponent(s.paneId)}/reply`, { text: s.text });
      setDone((d) => ({ ...d, [s.paneId]: "sent" }));
    } catch (err) {
      setDone((d) => ({ ...d, [s.paneId]: (err as Error).message }));
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      {sends.map((s) => {
        const o = done[s.paneId];
        if (o === "dismissed") return null;
        return (
          <div key={s.paneId} className="desk-send" role="group" aria-label={`Message for ${s.name}`}>
            <strong>Tell {s.name}</strong>
            <span>{s.text}</span>
            {o === "sent" ? <small className="ok">Sent to {s.name}.</small> : (
              <>
                {o && <small className="bad" role="alert">{o}</small>}
                <div className="actions">
                  <button className="primary" data-track="Steward send" disabled={busy !== null} onClick={() => void send(s)}>{busy === s.paneId ? "Sending…" : "Send"}</button>
                  <button onClick={() => setDone((d) => ({ ...d, [s.paneId]: "dismissed" }))}>Dismiss</button>
                </div>
              </>
            )}
          </div>
        );
      })}
    </>
  );
}

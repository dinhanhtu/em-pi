import { dropSend, sendNow, usePendingSends } from "../pendingSend.ts";

/** What a suggested-message send is waiting on: a few seconds to take it back, or the reason it failed. */
export function SendUndo() {
  const items = usePendingSends();
  if (items.length === 0) return null;
  return (
    <div className="send-undo" role="status">
      {items.map((i) => (
        <div key={i.id} className={`send-undo-row${i.state === "failed" ? " failed" : ""}`}>
          <span className="send-undo-text">{i.state === "failed" ? `Could not send to ${i.name}: ${i.error}` : `Sending to ${i.name}: ${i.text}`}</span>
          {i.state === "waiting" && <button type="button" data-track="Send a suggested message now" onClick={() => sendNow(i.id)}>Now</button>}
          <button type="button" data-track={i.state === "failed" ? "Dismiss a failed send" : "Undo a suggested send"} onClick={() => dropSend(i.id)}>{i.state === "failed" ? "Dismiss" : "Undo"}</button>
        </div>
      ))}
    </div>
  );
}

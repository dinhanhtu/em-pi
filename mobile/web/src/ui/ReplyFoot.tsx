import { useState } from "react";
import { del, get, post } from "../api.ts";
import { pinSnippet } from "../logic.ts";
import type { Entry, Pin } from "../types.ts";
import { CopyButton } from "./CopyButton.tsx";
import { SpeakButton } from "./SpeakButton.tsx";

interface Page { project: string; title: string; entries: Entry[] }

/**
 * VI, Speak and Copy for the reply a pane card shows, the same row each message has in the pane's transcript (Pin sits
 * with them and works as before). VI flips the whole project between English and Vietnamese through /api/translate. The card
 * only has the reply's text, so a Pin looks up the session's newest assistant message when it is tapped. A message that
 * was already pinned is shown as pinned by that first tap rather than unpinned, since the button read "Pin".
 */
export function ReplyFoot({ paneId, text, project, vi, onLang }: { paneId: string; text: string; project: string; vi: boolean; onLang: (next: boolean) => void }) {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    setBusy(true);
    try {
      const { id: session } = await get<{ id: string }>(`/api/panes/${encodeURIComponent(paneId)}/session`);
      const page = await get<Page>(`/api/sessions/${session}?limit=40`);
      const last = page.entries.findLast((e) => e.kind === "assistant" && e.at !== undefined);
      if (!last) throw new Error("This reply is not in the session log yet.");
      const list = `/api/pins?session=${encodeURIComponent(session)}`;
      const pinned = (await get<{ pins: Pin[] }>(list)).pins.some((p) => p.id === last.id);
      if (on && pinned) await del(`${list}&id=${encodeURIComponent(last.id)}`);
      else if (!pinned) await post("/api/pins", { session, id: last.id, at: last.at, ts: last.ts, kind: last.kind, snippet: pinSnippet(last), project: page.project, title: page.title });
      setOn(on ? !pinned : true);
    } catch (err) {
      window.alert((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="msg-foot card-reply-foot">
      <span />
      <button type="button" aria-pressed={on} disabled={busy} aria-label={on ? "Unpin this reply" : "Pin this reply"} onClick={() => void toggle()}>{on ? "Unpin" : "Pin"}</button>
      <button type="button" aria-pressed={vi} aria-label={vi ? `Show ${project}'s replies in English` : `Translate ${project}'s replies to Vietnamese`} onClick={() => onLang(!vi)}>{vi ? "EN" : "VI"}</button>
      <SpeakButton text={text} />
      <CopyButton text={() => text} onError={(m) => window.alert(m)} />
    </div>
  );
}

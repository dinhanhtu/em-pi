import { useRef, useState, type FormEvent } from "react";
import { post } from "../api.ts";
import { useDraft, useRecent, useStoredChoice } from "../hooks.ts";
import { DEFAULT_REPLY_MODE, REPLY_MODES, REPLY_MODE_LABEL, replyModeKey, withReplyMode } from "../replyMode.ts";
import { ClearField } from "./ClearField.tsx";
import { GhostLayer } from "./Ghost.tsx";
import { fromList } from "./ghostList.ts";
import { MicButton } from "./MicButton.tsx";
import { useGhost } from "./useGhost.ts";

/**
 * A message to one agent from the pane list, typed or spoken, so answering it does not mean opening the pane. The text stays
 * until it is sent (a refused send keeps it), and a sent one closes the keyboard on a touch screen like the pane's own box.
 */
export function QuickSend({ paneId, name, onSent }: { paneId: string; name: string; onSent: () => void }) {
  const [text, setText] = useDraft(`quick:${paneId}`);
  const [mode] = useStoredChoice(replyModeKey(paneId), REPLY_MODES, DEFAULT_REPLY_MODE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const [recent] = useRecent();
  const ghost = useGhost(text, true, box, fromList(recent), (value) => {
    setText(value);
    requestAnimationFrame(() => box.current?.setSelectionRange(value.length, value.length));
  });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    setError(null);
    try {
      await post(`/api/panes/${encodeURIComponent(paneId)}/send`, { text: withReplyMode(value, mode) });
      setText("");
      if (matchMedia("(pointer: coarse)").matches) box.current?.blur();
      onSent();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <form className="steward-ask quick-send" onSubmit={(e) => void submit(e)}>
        <ClearField value={text} onClear={() => { setText(""); box.current?.focus(); }}>
          <input ref={box} aria-label={`Message ${name}`} placeholder={mode === DEFAULT_REPLY_MODE ? "Message this agent" : `Message this agent (${REPLY_MODE_LABEL[mode]})`} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={ghost.onKeyDown} onSelect={ghost.sync} enterKeyHint="send" autoCapitalize="off" />
          <GhostLayer line={text} ghost={ghost} />
        </ClearField>
        <MicButton disabled={busy} onText={(said) => setText((old) => (old.trim() ? `${old.trimEnd()} ${said}` : said))} />
        <button type="submit" className="primary" disabled={busy || !text.trim()}>Send</button>
      </form>
      {error && <div className="error" role="alert">{error}</div>}
    </>
  );
}

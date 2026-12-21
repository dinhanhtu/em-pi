import { useRef, useState, type FormEvent } from "react";
import { post } from "../api.ts";
import { uploadAttachment } from "../attachUpload.ts";
import { useDraft, useRecent, useStoredChoice } from "../hooks.ts";
import { DEFAULT_REPLY_MODE, REPLY_MODES, replyModeKey, withReplyMode } from "../replyMode.ts";
import { AttachButton, AttachmentStrip, useAttachments } from "./Attachments.tsx";
import { ReplyModeMini } from "./ReplyModeChips.tsx";
import { ClearField } from "./ClearField.tsx";
import { GhostLayer } from "./Ghost.tsx";
import { fromList } from "./ghostList.ts";
import { PinIcon } from "./icons.tsx";
import { MicButton } from "./MicButton.tsx";
import { useGhost } from "./useGhost.ts";

/**
 * A message to one agent from the pane list, typed or spoken, so answering it does not mean opening the pane. The text stays
 * until it is sent (a refused send keeps it), and a sent one closes the keyboard on a touch screen like the pane's own box.
 */
export function QuickSend({ paneId, name, onSent, pinned, onPin }: { paneId: string; name: string; onSent: () => void; pinned: boolean; onPin: () => void }) {
  const [text, setText] = useDraft(`quick:${paneId}`);
  const [mode, setMode] = useStoredChoice(replyModeKey(paneId), REPLY_MODES, DEFAULT_REPLY_MODE);
  const [busy, setBusy] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const pics = useAttachments(uploadAttachment);
  const { files, uploading, clear } = pics;
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const [recent] = useRecent();
  const ghost = useGhost(text, true, box, fromList(recent), (value) => {
    setText(value);
    requestAnimationFrame(() => box.current?.setSelectionRange(value.length, value.length));
  });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if ((!value && files.length === 0) || busy || uploading > 0) return;
    setBusy(true);
    setError(null);
    try {
      await post(`/api/panes/${encodeURIComponent(paneId)}/send`, { text: withReplyMode([...files.map((f) => `@${f.path}`), value].filter(Boolean).join(" "), mode) });
      setText("");
      clear();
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
          <ReplyModeMini mode={mode} onChange={setMode} />
          {/* Enter adds a line, as in the pane's own box; Ctrl+Enter or Send sends. */}
          <textarea ref={box} rows={1} aria-label={`Message ${name}`} placeholder="Message" value={text} onChange={(e) => setText(e.target.value)} onSelect={ghost.sync} autoCapitalize="off"
            onKeyDown={(e) => {
              ghost.onKeyDown(e);
              if (!e.defaultPrevented && e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); }
            }} />
          <GhostLayer line={text} ghost={ghost} />
          {/* Attach and Recent sit behind the + in the box, so the card spends one row on the message. */}
          <span className="field-mic">
            <button type="button" className="field-plus" aria-expanded={toolsOpen} aria-label={toolsOpen ? "Hide attach and recent pictures" : "Show attach and recent pictures"} onClick={() => setToolsOpen(!toolsOpen)}>{toolsOpen ? "\u00d7" : "+"}</button>
            <MicButton disabled={busy} onText={(said) => setText((old) => (old.trim() ? `${old.trimEnd()} ${said}` : said))} />
          </span>
        </ClearField>
        {/* The pane's own Pin, one tap from the message box instead of behind the card's actions. */}
        <button type="button" className="quick-pin" aria-pressed={pinned} aria-label={pinned ? `Unpin ${name}` : `Pin ${name} to the top`} title="Keep this pane at the top of the list" onClick={onPin}><PinIcon /></button>
        <button type="submit" className="primary" disabled={busy || uploading > 0 || (!text.trim() && files.length === 0)}>Send</button>
      </form>
      {/* Kept mounted while shut: the file input must outlive the click that opens the picker. */}
      <div className="quick-tools" hidden={!toolsOpen} onClickCapture={(e) => { if ((e.target as HTMLElement).closest(".attach-btn, .attach-recent")) setToolsOpen(false); }}>
        <AttachButton pics={pics} />
      </div>
      <AttachmentStrip pics={pics} />
      {error && <div className="error" role="alert">{error}</div>}
    </>
  );
}

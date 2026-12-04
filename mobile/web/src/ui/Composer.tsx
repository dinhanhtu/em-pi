import { useCallback, useRef, useState } from "react";
import { useDictation } from "../dictation.ts";
import { prepareImage } from "../image.ts";
import { NO_MODS, withMods, type Mods } from "../keys.ts";
import { MicIcon, PaperclipIcon } from "./icons.tsx";
import { SnippetBar } from "./SnippetBar.tsx";

const KEYS: [label: string, key: string, name: string][] = [
  ["Esc", "Escape", "Escape"],
  ["Tab", "Tab", "Tab"],
  ["[", "[", "Left bracket"],
  ["]", "]", "Right bracket"],
  ["\u23ce", "Enter", "Enter"],
  ["\u2190", "Left", "Left"],
  ["\u2191", "Up", "Up"],
  ["\u2193", "Down", "Down"],
  ["\u2192", "Right", "Right"],
  ["^C", "C-c", "Control C"],
  ["y", "y", "y"],
  ["n", "n", "n"],
];

interface Props {
  onKey: (key: string) => void;
  onSend: (text: string) => Promise<void>;
}

/** Ctrl and Alt are armed with a tap and apply to the next key: one of these, or a letter typed in the message box. */
export function QuickKeys({ onKey, mods, onMods }: Pick<Props, "onKey"> & { mods: Mods; onMods: (m: Mods) => void }) {
  const arm = (name: keyof Mods, label: string) => (
    <button aria-pressed={mods[name]} aria-label={`${label} for the next key`} onClick={() => onMods({ ...mods, [name]: !mods[name] })}>{label}</button>
  );
  return (
    <div className="keys" role="toolbar" aria-label="Quick keys">
      {KEYS.slice(0, 2).map(([label, key, name]) => <button key={key} aria-label={name} onClick={() => onKey(withMods(key, mods))}>{label}</button>)}
      {arm("ctrl", "Ctrl")}
      {arm("alt", "Alt")}
      {KEYS.slice(2).map(([label, key, name]) => <button key={key} aria-label={name} onClick={() => onKey(withMods(key, mods))}>{label}</button>)}
    </div>
  );
}

interface Attached {
  path: string;
  preview: string;
}

/**
 * A message box. `onAttach` uploads one picture and returns the path the agent can read it at.
 * While the agent `working` and nothing is typed, the Send button is Stop (`onStop`, like Esc); typing a message brings Send back.
 */
export function Composer({ onSend, onAttach, working, onStop, project, mods = NO_MODS, onModKey }: Pick<Props, "onSend"> & { onAttach: (file: Blob) => Promise<string>; working: boolean; onStop: () => void; project?: string; mods?: Mods; onModKey?: (key: string) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<Attached[]>([]);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  const attach = async (picked: FileList | null) => {
    if (!picked) return;
    setError(null);
    for (const file of Array.from(picked)) {
      setUploading((n) => n + 1);
      try {
        const blob = await prepareImage(file);
        const path = await onAttach(blob);
        setFiles((old) => [...old, { path, preview: URL.createObjectURL(blob) }]);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (picker.current) picker.current.value = "";
  };
  const drop = (f: Attached) => {
    URL.revokeObjectURL(f.preview);
    setFiles((old) => old.filter((x) => x !== f));
  };

  const send = async () => {
    const value = text.trim();
    if ((!value && files.length === 0) || busy || uploading > 0) return;
    // `@path` first, then a space even with no words after it: that closes the agent's file picker so Enter submits.
    const refs = files.map((f) => `@${f.path}`).join(" ");
    setBusy(true);
    try {
      await onSend(files.length ? `${refs} ${value}` : value);
      files.forEach((f) => URL.revokeObjectURL(f.preview));
      setFiles([]);
      setText("");
    } finally {
      setBusy(false);
      box.current?.focus();
    }
  };

  const useSnippet = (s: string) => {
    setText((old) => (old.trim() ? `${old.trimEnd()} ${s}` : s));
    box.current?.focus();
  };

  const addText = useCallback((spoken: string) => {
    setText((old) => (old.trim() ? `${old.trimEnd()} ${spoken}` : spoken));
    box.current?.focus();
  }, []);
  const voice = useDictation(addText);
  const clock = `${Math.floor(voice.seconds / 60)}:${String(voice.seconds % 60).padStart(2, "0")}`;

  const stop = working && !text.trim() && files.length === 0 && uploading === 0;

  return (
    <>
      {(files.length > 0 || uploading > 0 || error) && (
        <div className="attachments">
          {files.map((f) => (
            <button key={f.path} type="button" className="attachment" aria-label="Remove picture" onClick={() => drop(f)}>
              <img src={f.preview} alt="" />
              <span aria-hidden="true">{"\u00d7"}</span>
            </button>
          ))}
          {uploading > 0 && <span className="attachment-note">Uploading…</span>}
          {error && <span className="attachment-note error" role="alert">{error}</span>}
        </div>
      )}
      {(voice.phase !== "idle" || voice.error) && (
        <div className="attachments voice-strip" role="status">
          {voice.phase === "recording" && <><span className="rec-dot" aria-hidden="true" /><span className="attachment-note">Recording {clock}. Tap the microphone to finish.</span><button type="button" onClick={voice.cancel}>Cancel</button></>}
          {voice.phase === "transcribing" && <span className="attachment-note">Transcribing…</span>}
          {voice.error && <span className="attachment-note error" role="alert">{voice.error}</span>}
        </div>
      )}
      <SnippetBar onUse={useSnippet} onSend={onSend} project={project} />
      <form className="composer" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <input ref={picker} type="file" accept="image/*" multiple hidden onChange={(e) => void attach(e.target.files)} />
        <button type="button" className="attach-btn" aria-label="Attach a picture" onClick={() => picker.current?.click()}><PaperclipIcon /></button>
        {voice.ready && (
          <button type="button" className={`attach-btn mic-btn${voice.phase === "recording" ? " recording" : ""}`} aria-label={voice.phase === "recording" ? "Finish dictating" : "Dictate a message"} aria-pressed={voice.phase === "recording"} disabled={voice.phase === "transcribing"} onClick={() => void voice.toggle()}><MicIcon /></button>
        )}
        <textarea
          ref={box}
          rows={1}
          value={text}
          placeholder="Message the agent"
          aria-label="Message to the agent"
          enterKeyHint="send"
          autoCapitalize="off"
          onChange={(e) => {
            const value = e.target.value;
            // With Ctrl or Alt armed, the one character just typed is sent as that combination instead of landing in the box.
            const typed = value.length === text.length + 1 && value.startsWith(text) ? value.slice(-1) : "";
            const combo = typed && (mods.ctrl || mods.alt) ? withMods(typed, mods) : typed;
            if (onModKey && combo !== typed) onModKey(combo);
            else setText(value);
          }}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void send(); } }}
        />
        {stop ? (
          <button type="button" className="stop" aria-label="Stop the agent's current turn" onClick={onStop}>Stop</button>
        ) : (
          <button type="submit" className="primary" disabled={busy || uploading > 0 || (!text.trim() && files.length === 0)}>Send</button>
        )}
      </form>
    </>
  );
}

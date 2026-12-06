import { useEffect, useRef, useState } from "react";
import { useDraft, useRecent, useStoredFlag } from "../hooks.ts";
import { clearShared } from "../android.ts";
import { attachFailure } from "../logic.ts";
import { prepareImage } from "../image.ts";
import { NO_MODS, withMods, type Mods } from "../keys.ts";
import { takeShare } from "../shareStash.ts";
import { PaperclipIcon } from "./icons.tsx";
import { SnippetBar } from "./SnippetBar.tsx";

// One scrolling row: what an agent's prompts need most (Esc, Enter, arrows, Tab, ^C, y, n) comes first, so it is in view without scrolling.
const KEYS: [label: string, key: string, name: string][] = [
  ["Esc", "Escape", "Escape"],
  ["\u23ce", "Enter", "Enter"],
  ["\u2190", "Left", "Left"],
  ["\u2191", "Up", "Up"],
  ["\u2193", "Down", "Down"],
  ["\u2192", "Right", "Right"],
  ["Tab", "Tab", "Tab"],
  ["^C", "C-c", "Control C"],
  ["y", "y", "y"],
  ["n", "n", "n"],
];
const AFTER_MODS: [label: string, key: string, name: string][] = [
  ["[", "[", "Left bracket"],
  ["]", "]", "Right bracket"],
  ["\u232b", "BSpace", "Backspace"],
];

// Behind the \u22ef key. Names are tmux's, which the server passes straight to `tmux send-keys`.
const MORE: [label: string, key: string, name: string][] = [
  ["\u21e7Tab", "BTab", "Shift Tab"],
  ["Home", "Home", "Home"],
  ["End", "End", "End"],
  ["Del", "DC", "Delete"],
  ["PgUp", "PageUp", "Page up"],
  ["PgDn", "PageDown", "Page down"],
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
  const [more, setMore] = useStoredFlag("pane-more-keys", false);
  const row = useRef<HTMLDivElement>(null);
  const open = (on: boolean) => {
    setMore(on);
    if (on) requestAnimationFrame(() => row.current?.scrollTo({ left: row.current.scrollWidth, behavior: "smooth" }));
  };
  return (
    <div ref={row} className="keys" role="toolbar" aria-label="Quick keys">
      {KEYS.map(([label, key, name]) => <button key={key} aria-label={name} onClick={() => onKey(withMods(key, mods))}>{label}</button>)}
      {arm("ctrl", "Ctrl")}
      {arm("alt", "Alt")}
      {AFTER_MODS.map(([label, key, name]) => <button key={key} aria-label={name} onClick={() => onKey(withMods(key, mods))}>{label}</button>)}
      <button aria-pressed={more} aria-label="More keys" onClick={() => open(!more)}>{"\u22ef"}</button>
      {more && MORE.map(([label, key, name]) => <button key={key} aria-label={name} onClick={() => onKey(key)}>{label}</button>)}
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
 * `ghost` is the message the agent itself suggests: it is put in an empty box once per suggestion, to send as it is or edit.
 */
export function Composer({ onSend, onAttach, working, onStop, project, draftKey, ghost = null, mods = NO_MODS, onModKey }: Pick<Props, "onSend"> & { draftKey?: string; ghost?: string | null; onAttach: (file: Blob) => Promise<string>; working: boolean; onStop: () => void; project?: string; mods?: Mods; onModKey?: (key: string) => void }) {
  const [text, setText] = useDraft(draftKey);
  const [recent, remember] = useRecent();
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<Attached[]>([]);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const filled = useRef<string | null>(null);
  const [suggested, setSuggested] = useState<string | null>(null);
  // Once per suggestion, and never over anything typed or attached: a box the person emptied stays empty.
  useEffect(() => {
    if (!ghost) {
      filled.current = null;
      return;
    }
    if (ghost === filled.current || text.trim() || files.length > 0 || uploading > 0) return;
    filled.current = ghost;
    setSuggested(ghost);
    setText(ghost);
  }, [ghost]);

  const attach = async (picked: ArrayLike<File> | null) => {
    setError(null);
    // A picker that closes without a file sends nothing; say so rather than doing nothing.
    if (!picked || picked.length === 0) {
      setError("The picker gave no file. Try again, or pick from Gallery or Files.");
      return;
    }
    for (const file of Array.from(picked)) {
      setUploading((n) => n + 1);
      try {
        // Scaled down when it can be; a picture the phone's browser cannot decode goes up as picked, and the server
        // checks the format from its bytes.
        const blob = await prepareImage(file).catch(() => file);
        const path = await onAttach(blob);
        setFiles((old) => [...old, { path, preview: URL.createObjectURL(blob) }]);
      } catch (err) {
        setError(attachFailure(err, file));
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (picker.current) picker.current.value = "";
  };
  // A picture or text shared from another app (Android) arrives here once the user has picked this pane: it is only
  // put in the box, so the user can add words or remove it before pressing Send.
  useEffect(() => {
    const shared = takeShare();
    if (!shared) return;
    if (shared.text) setText(shared.text);
    void (async () => {
      const got: File[] = [];
      for (const f of shared.files) {
        try {
          got.push(new File([await (await fetch(f.url)).blob()], "shared", { type: f.type }));
        } catch {
          setError("Could not read a shared picture.");
        }
      }
      await attach(got);
      clearShared();
    })();
  }, []);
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
      remember(value);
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
      {suggested !== null && text === suggested && <div className="ghost-hint">The agent suggests this: send it as it is, or edit it.</div>}
      <SnippetBar onUse={useSnippet} onSend={onSend} project={project} recent={recent} />
      <form className="composer" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <input ref={picker} type="file" accept="image/*" multiple hidden onChange={(e) => void attach(e.target.files)} />
        <button type="button" className="attach-btn" aria-label="Attach a picture" onClick={() => picker.current?.click()}><PaperclipIcon /></button>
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

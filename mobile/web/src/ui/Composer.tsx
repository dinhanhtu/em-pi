import { useEffect, useRef, useState, type ReactNode } from "react";
import { useDraft, useKeyHold, useRecent, useStoredChoice, useStoredFlag, useStoredText } from "../hooks.ts";
import { DEFAULT_REPLY_MODE, REPLY_MODES, replyModeKey, splitReplyMode, withReplyMode } from "../replyMode.ts";
import { ReplyModeMini } from "./ReplyModeChips.tsx";
import { clearShared } from "../android.ts";
import { keepScreenOn } from "../awake.ts";
import { browserAwakeEnv } from "../awakeBrowser.ts";
import { NO_MODS, repeatsOnHold, withMods, type Mods } from "../keys.ts";
import { takeShare } from "../shareStash.ts";
import { ArrowPad } from "./ArrowPad.tsx";
import { AttachMore, AttachmentStrip, PaperclipButton, useAttachments } from "./Attachments.tsx";
import { ClearField } from "./ClearField.tsx";
import { GhostLayer } from "./Ghost.tsx";
import { fromList } from "./ghostList.ts";
import { ghostWasSent, markGhostSent } from "../ghostSent.ts";
import { listThenShell } from "./ghostSources.ts";
import { MicButton } from "./MicButton.tsx";
import { WordingButton } from "./WordingButton.tsx";
import { SessionsIcon } from "./icons.tsx";
import { AtProjects } from "./AtProjects.tsx";
import { useAutosize } from "./useAutosize.ts";
import { useGhost } from "./useGhost.ts";
import "./composer.css";
import "./keyrow.css";
import { SnippetBar } from "./SnippetBar.tsx";

// One scrolling row. Enter, arrows, ^C, y and n are not here: the key pad has the movement keys, and Ctrl then c sends ^C.
// Shift-Tab (⇧Tab) cycles the permission mode in Claude Code and omp, so it earns a spot in the always-visible row, not the overflow.
// Shut, the row keeps what a prompt needs most; the \u22ef key opens the rest (and the keys passed as `children`) after it.
const KEYS: [label: string, key: string, name: string][] = [
  ["Esc", "Escape", "Escape"],
  ["Tab", "Tab", "Tab"],
];
const AFTER_MODS: [label: string, key: string, name: string][] = [
  ["\u21e7Tab", "BTab", "Shift Tab"],
  ["Space", "Space", "Space"],
  ["x", "x", "x"],
  ["[", "[", "Left bracket"],
  ["]", "]", "Right bracket"],
  ["\u232b", "BSpace", "Backspace"],
  // Clearing a typed line took one ⌫ per letter (37 taps in a row in the usage log); ^U erases back to the line start in one,
  // in a shell and in the omp and Claude Code input boxes alike.
  ["^U", "C-u", "Erase to line start"],
  // The log still shows 65 ⌫ taps in a minute (after ^U existed): fixing a few words is too much for ⌫ and too little for ^U.
  // ^W erases one word back, in a shell and in the omp and Claude Code input boxes alike, and repeats while held.
  ["^W", "C-w", "Erase a word"],
];

// The key pad, in grid order (3 columns): backspace, up, erase line / left, enter, right / down. A blank cell has no key.
const PAD: [label: string, key: string, name: string][] = [
  ["\u232b", "BSpace", "Backspace"],
  ["\u2191", "Up", "Up"],
  ["^U", "C-u", "Erase to line start"],
  ["\u2190", "Left", "Left"],
  ["\u23ce", "Enter", "Enter"],
  ["\u2192", "Right", "Right"],
  ["", "", ""],
  ["\u2193", "Down", "Down"],
];

// Behind the \u22ef key, after AFTER_MODS. Names are tmux's, which the server passes straight to `tmux send-keys`.
const MORE: [label: string, key: string, name: string][] = [
  ["Home", "Home", "Home"],
  ["End", "End", "End"],
  ["Del", "DC", "Delete"],
  ["PgUp", "PageUp", "Page up"],
  ["PgDn", "PageDown", "Page down"],
];

interface Props {
  onKey: (key: string) => void;
  /** Resolves false when nothing was sent, so the draft stays in the box. */
  onSend: (text: string) => Promise<void | false>;
}

/** Chips that share the quick keys' row: `before` ahead of the keys, `after` behind them. */
export interface KeySlots {
  before?: ReactNode;
  after?: ReactNode;
}

/**
 * `children` are more keys after the \u22ef key. `before` and `after` are other chips that ride in the same one scrolling row (the reply
 * style and saved messages, or the recent commands), so a phone spends one bar on them instead of two.
 * Ctrl and Alt are armed with a tap and apply to the next key: one of these, or a letter typed in the message box.
 */
export function QuickKeys({ onKey, mods, onMods, padKey, before, after, children }: Pick<Props, "onKey"> & KeySlots & { mods: Mods; onMods: (m: Mods) => void; padKey: string; children?: ReactNode }) {
  const arm = (name: keyof Mods, label: string) => (
    <button aria-pressed={mods[name]} aria-label={`${label} for the next key`} onClick={() => onMods({ ...mods, [name]: !mods[name] })}>{label}</button>
  );
  const [more, setMore] = useStoredFlag("pane-more-keys", false);
  const [spot, setSpot] = useStoredText(`pane-key-pad-at:${padKey}`, "0,0");
  const padBox = useRef<HTMLDivElement>(null);
  const grab = useRef<{ x: number; y: number } | null>(null);
  const [dx, dy] = spot.split(",").map(Number);
  const [pad, setPad] = useStoredFlag("pane-key-pad", true);
  const row = useRef<HTMLDivElement>(null);
  const moreKey = useRef<HTMLButtonElement>(null);
  const open = (on: boolean) => {
    setMore(on);
    // To the \u22ef key, not the row's end: the chips after the keys would otherwise be what the scroll lands on.
    if (on) requestAnimationFrame(() => {
      const r = row.current;
      const b = moreKey.current;
      if (r && b) r.scrollTo({ left: r.scrollLeft + b.getBoundingClientRect().left - r.getBoundingClientRect().left - 8, behavior: "smooth" });
    });
  };
  // Movement keys keep sending while held; a tap still sends once, with the modifiers armed at press time.
  const hold = useKeyHold(onKey);
  const press = (key: string) => {
    const resolved = withMods(key, mods);
    return repeatsOnHold(key) ? hold(resolved) : { onClick: () => onKey(resolved) };
  };
  return (
    <>
    {pad && (
      // The keys a prompt needs, big enough to hit one-handed. The zero-height holder lets the pad float over the terminal
      // just above the row instead of pushing the screen up; the grip moves it, and it stays where it was left.
      <div className="key-pad-holder">
        <div ref={padBox} className="key-pad" role="group" aria-label="Key pad" data-keyboard style={{ translate: `${dx || 0}px ${dy || 0}px` }}>
          <div
            className="key-pad-grip"
            role="separator"
            aria-label="Drag to move the key pad"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              grab.current = { x: e.clientX - (dx || 0), y: e.clientY - (dy || 0) };
            }}
            onPointerMove={(e) => {
              if (!grab.current || !padBox.current) return;
              // Judged against where the pad sits now, so it can never be dragged off the screen where it could not be dragged back.
              const r = padBox.current.getBoundingClientRect();
              let x = e.clientX - grab.current.x;
              let y = e.clientY - grab.current.y;
              x += Math.max(0, -(r.left + (x - (dx || 0)))) - Math.max(0, r.right + (x - (dx || 0)) - window.innerWidth);
              y += Math.max(0, -(r.top + (y - (dy || 0)))) - Math.max(0, r.bottom + (y - (dy || 0)) - window.innerHeight);
              setSpot(`${Math.round(x)},${Math.round(y)}`);
            }}
            onPointerUp={() => (grab.current = null)}
            onPointerCancel={() => (grab.current = null)}
          />
          {PAD.map(([label, key, name], i) => !key ? <span key={i} /> : <button key={key} aria-label={name} {...press(key)}>{label}</button>)}
        </div>
      </div>
    )}
    <div ref={row} className="keys" role="toolbar" aria-label="Quick keys" data-keyboard>
      {before}
      {before && <span className="keys-sep" aria-hidden />}
      <ArrowPad onKey={onKey} />
      <button aria-pressed={pad} aria-label="Key pad" data-track="Key pad" onClick={() => setPad(!pad)}>Pad</button>
      {KEYS.map(([label, key, name]) => <button key={key} aria-label={name} {...press(key)}>{label}</button>)}
      {arm("ctrl", "Ctrl")}
      {arm("alt", "Alt")}
      <button ref={moreKey} aria-pressed={more} aria-expanded={more} aria-label="More keys" onClick={() => open(!more)}>{"\u22ef"}</button>
      {more && [...AFTER_MODS, ...MORE].map(([label, key, name]) => <button key={key} aria-label={name} {...press(key)}>{label}</button>)}
      {more && children}
      {after && <span className="keys-sep" aria-hidden />}
      {after}
    </div>
    </>
  );
}

/**
 * A message box. `onAttach` uploads one picture or document and returns the path the agent can read it at.
 * While the agent `working` and nothing is typed, the Send button is Stop (`onStop`, like Esc); typing a message brings Send back.
 * `ghost` is the message the agent itself suggests: it is put in an empty box once per suggestion, to send as it is or edit.
 */
export function Composer({ onSend, onDefer, onAttach, shell = false, working, onStop, project, draftKey, modeKey, ghost: offered = null, mods: armed = NO_MODS, onModKey, keyRow, onKeysShut }: Pick<Props, "onSend"> & { onDefer?: (text: string, files: string[]) => Promise<void | false>; keyRow?: (slots: KeySlots) => ReactNode; onKeysShut?: () => void; draftKey?: string; modeKey?: string; ghost?: string | null; onAttach?: (file: Blob, name: string, isImage: boolean) => Promise<string>; shell?: boolean; working: boolean; onStop: () => void; project?: string; mods?: Mods; onModKey?: (key: string) => void }) {
  // The agent learns from earlier messages, so its offer can start with the mode note it saw; the chosen mode adds its own on send.
  const ghost = offered ? splitReplyMode(offered).body.trim() || null : null;
  const [text, setText] = useDraft(draftKey);
  const [mode, setMode] = useStoredChoice(replyModeKey(modeKey ?? ""), REPLY_MODES, DEFAULT_REPLY_MODE);
  const [recent, remember, forget] = useRecent(shell ? "shell-recent" : undefined);
  const [busy, setBusy] = useState(false);
  const [recentOpen, setRecentOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  // Shut by default: the keys, saved messages and recent commands are one row that costs the screen a line, so they open from the + tray and stay as left.
  const [keysOpen, setKeysOpen] = useStoredFlag("pane-keys-open", false);
  const showKeys = keysOpen && !!keyRow;
  // An armed Ctrl or Alt belongs to the row that armed it: with the row shut a typed letter is only a letter.
  const mods = showKeys ? armed : NO_MODS;
  const toggleKeys = () => {
    if (showKeys) onKeysShut?.();
    setKeysOpen(!showKeys);
  };
  const keysChip = <button aria-pressed aria-label="Hide the key row" onClick={toggleKeys}>{"\u2328"} {"\u00d7"}</button>;
  const pics = useAttachments(onAttach ?? (() => Promise.reject(new Error("This box takes no pictures."))));
  const { files, uploading, setError, attach, clear } = pics;
  const box = useRef<HTMLTextAreaElement>(null);
  useAutosize(box, text);
  // Watching a long run should not mean touching the screen to keep it lit.
  useEffect(() => (working ? keepScreenOn(browserAwakeEnv()) : undefined), [working]);
  const filled = useRef<string | null>(null);
  const [suggested, setSuggested] = useState<string | null>(null);
  // Once per suggestion, and never over anything typed or attached: a box the person emptied stays empty.
  useEffect(() => {
    if (!ghost) {
      filled.current = null;
      return;
    }
    if (ghost === filled.current || ghostWasSent(modeKey, ghost) || text.trim() || files.length > 0 || uploading > 0) return;
    filled.current = ghost;
    setSuggested(ghost);
    setText(ghost);
  }, [ghost]);

  // A picture or text shared from another app (Android) arrives here once the user has picked this pane: it is only
  // put in the box, so the user can add words or remove it before pressing Send.
  useEffect(() => {
    if (shell) return; // a shared picture is for an agent: leave it until one is picked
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
  const send = async () => {
    const value = text.trim();
    if ((!value && files.length === 0) || busy || uploading > 0) return;
    // `@path` first, then a space even with no words after it: that closes the agent's file picker so Enter submits.
    const refs = files.map((f) => `@${f.path}`).join(" ");
    setBusy(true);
    let sent = false;
    try {
      const asked = shell || !modeKey ? value : withReplyMode(value, mode);
      if ((await onSend(files.length ? `${refs} ${asked}` : asked)) === false) return;
      if (ghost && modeKey && value === ghost) markGhostSent(modeKey, ghost);
      remember(value);
      clear();
      setText("");
      sent = true;
    } finally {
      setBusy(false);
      // On a phone the open keyboard hides the transcript where the reply lands, so a sent message closes it; a refused one keeps the draft and the keyboard.
      if (sent && matchMedia("(pointer: coarse)").matches) box.current?.blur();
      else box.current?.focus();
    }
  };

  const defer = async () => {
    if (!onDefer) return;
    const value = text.trim();
    if ((!value && files.length === 0) || busy || uploading > 0) return;
    setBusy(true);
    try {
      const asked = shell || !modeKey ? value : withReplyMode(value, mode);
      if ((await onDefer(asked, files.map((f) => f.path))) === false) return;
      clear();
      setText("");
    } finally {
      setBusy(false);
    }
  };

  // A command box suggests from commands sent here, then the host's zsh history; a message box only from messages sent from this phone.
  const ghostBox = useGhost(text, true, box, shell ? listThenShell(recent) : fromList(recent), (value) => {
    setText(value);
    requestAnimationFrame(() => box.current?.setSelectionRange(value.length, value.length));
  });
  const useSnippet = (s: string) => {
    setText((old) => (old.trim() ? `${old.trimEnd()} ${s}` : s));
    box.current?.focus();
  };

  const stop = working && !text.trim() && files.length === 0 && uploading === 0;

  // Opened, the recent commands are the row's chips after the keys: bring the first into view instead of leaving them off to the right.
  const firstRecent = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (recentOpen) firstRecent.current?.scrollIntoView({ inline: "start", block: "nearest", behavior: "smooth" });
  }, [recentOpen]);
  // Shut it is one chip; a tap lists the commands, and choosing one (or forgetting them) shuts it again.
  const recentChips = shell && recent.length > 0 && (recentOpen ? (
    <>
      {recent.map((cmd, i) => <button key={cmd} ref={i === 0 ? firstRecent : undefined} title={cmd} onClick={() => { setText(cmd); setRecentOpen(false); box.current?.focus(); }}>{cmd}</button>)}
      <button aria-label="Forget recent commands" onClick={() => { forget(); setRecentOpen(false); }}>{"\u00d7"}</button>
    </>
  ) : (
    <button aria-pressed aria-expanded={false} aria-label="Recent commands. Tap to list" onClick={() => setRecentOpen(true)}>{"\u21ba"} Recent ({recent.length}) {"\u25be"}</button>
  ));

  return (
    <>
      <AttachmentStrip pics={pics} />
      {!shell && <AtProjects text={text} onText={(next) => { setText(next); box.current?.focus(); }} />}
      {suggested !== null && text === suggested && <div className="ghost-hint">The agent suggests this: send it as it is, or edit it.</div>}
      {/* With the keys shown they own the one row and the chips ride in it; with them hidden the chips keep a row of their own. */}
      {shell && showKeys && keyRow!({ before: keysChip, after: recentChips && <span className="keys-group recent-cmds" role="group" aria-label="Recent commands">{recentChips}</span> })}
      {!shell && <SnippetBar onUse={useSnippet} onSend={onSend} project={project} recent={recent} host={(chips) => (showKeys ? keyRow!({ before: keysChip, after: chips }) : null)} />}
      <form className="composer composer-stack" data-tools={toolsOpen ? "open" : "shut"} onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <button type="button" className="attach-btn composer-more" aria-expanded={toolsOpen} aria-label={toolsOpen ? "Hide camera and recent pictures" : "Show camera and recent pictures"} onClick={() => setToolsOpen(!toolsOpen)}>{toolsOpen ? "\u00d7" : "+"}</button>
        <span className="composer-tools" hidden={!toolsOpen} onClickCapture={(e) => { if ((e.target as HTMLElement).closest(".attach-btn, .attach-recent")) setToolsOpen(false); }}>
          {keyRow && <button type="button" className="attach-btn" aria-pressed={showKeys} aria-label={showKeys ? "Hide the key row" : "Show the key row, saved messages and recent commands"} onClick={toggleKeys}>{"\u2328"}</button>}
          {!shell && <AttachMore pics={pics} />}
        </span>
        <ClearField value={text} label={shell ? "Clear the command" : "Clear the message"} onClear={() => { setText(""); box.current?.focus(); }}>
        <textarea
          ref={box}
          data-kept={draftKey ? "" : undefined}
          rows={1}
          value={text}
          placeholder={shell ? "Run a command" : modeKey ? "Message" : "Message the agent"}
          aria-label={shell ? "Command to run" : "Message to the agent"}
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
          onSelect={ghostBox.sync}
          onKeyDown={(e) => {
            ghostBox.onKeyDown(e);
            if (!e.defaultPrevented && e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void send(); }
          }}
        />
        <GhostLayer line={text} ghost={ghostBox} />
        {/* Inside the box, so a recording in progress is always in view and the row has one control fewer. */}
        {!shell && modeKey && <ReplyModeMini mode={mode} onChange={setMode} />}
        {!shell && <span className="field-mic"><WordingButton text={text} onText={setText} disabled={busy || uploading > 0} onError={setError} />{onDefer && (text.trim() || files.length > 0) && <button type="button" className="field-defer" disabled={busy || uploading > 0} aria-label="Save message for later" title="Save for later" onClick={() => void defer()}><SessionsIcon /></button>}<PaperclipButton pics={pics} className="field-clip" /><MicButton onText={useSnippet} disabled={busy || uploading > 0} /></span>}
        </ClearField>
        {stop ? (
          <button type="button" className="stop" aria-label="Stop the agent's current turn" onClick={onStop}>Stop</button>
        ) : (
          <button type="submit" className="primary" disabled={busy || uploading > 0 || (!text.trim() && files.length === 0)}>Send</button>
        )}
      </form>
    </>
  );
}

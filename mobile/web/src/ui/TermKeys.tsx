import { useState } from "react";
import { post } from "../api.ts";
import { NO_MODS, type Mods } from "../keys.ts";
import { QuickKeys, type KeySlots } from "./Composer.tsx";

// What a shell needs and a phone keyboard lacks: Ctrl letters, function keys, and punctuation that hides behind its symbols page.
// ^U is not here: the quick keys already carry it.
const CTRL: [label: string, key: string][] = [["^D", "C-d"], ["^Z", "C-z"], ["^L", "C-l"], ["^R", "C-r"], ["^A", "C-a"], ["^E", "C-e"], ["^W", "C-w"]];
const FKEYS = Array.from({ length: 12 }, (_, i) => `F${i + 1}`);
const SYMBOLS = [..."/-|~_\\$&*<>{}"];

/**
 * One scrolling row like a terminal app's key bar: Esc, Tab, sticky Ctrl and Alt, arrows, then the shell's punctuation, Ctrl letters and F-keys,
 * sent to the pane (`/termkey`). `mods` and `onMods` let the message box share the armed Ctrl/Alt, so Ctrl then a typed letter sends the chord.
 * Tapping must not take focus from the terminal or the box, or the phone keyboard closes.
 * `onSent` runs as a key goes out, so the screen above can follow what it does (Enter prints a new line).
 */
export function TermKeys({ paneId, mods, onMods, onSent, before, after }: KeySlots & { paneId: string; mods?: Mods; onMods?: (m: Mods) => void; onSent?: () => void }) {
  const [own, setOwn] = useState<Mods>(NO_MODS);
  const [error, setError] = useState<string | null>(null);
  const armed = mods ?? own;
  const arm = onMods ?? setOwn;
  const send = (body: { key: string } | { text: string }) => {
    arm(NO_MODS);
    setError(null);
    onSent?.();
    return post(`/api/panes/${encodeURIComponent(paneId)}/termkey`, body).then(() => undefined, (err: Error) => setError(err.message));
  };
  return (
    <div className="term-keys" onMouseDown={(e) => e.preventDefault()}>
      {error && <div className="error" role="alert">{error}</div>}
      <QuickKeys key={paneId} padKey={paneId} mods={armed} onMods={arm} before={before} after={after} onKey={(key) => send({ key })}>
        {SYMBOLS.map((s) => <button key={s} aria-label={`Type ${s}`} onClick={() => void send({ text: s })}>{s}</button>)}
        {CTRL.map(([label, key]) => <button key={key} aria-label={`Control ${key.slice(2).toUpperCase()}`} onClick={() => void send({ key })}>{label}</button>)}
        {FKEYS.map((k) => <button key={k} onClick={() => void send({ key: k })}>{k}</button>)}
      </QuickKeys>
    </div>
  );
}

import { useState } from "react";
import { post } from "../api.ts";
import { NO_MODS, type Mods } from "../keys.ts";
import { QuickKeys } from "./Composer.tsx";

// What a shell needs and a phone keyboard lacks: Ctrl letters, function keys, and punctuation that hides behind its symbols page.
// ^U is not here: the quick keys above already carry it.
const CTRL: [label: string, key: string][] = [["^D", "C-d"], ["^Z", "C-z"], ["^L", "C-l"], ["^R", "C-r"], ["^A", "C-a"], ["^E", "C-e"], ["^W", "C-w"]];
const FKEYS = Array.from({ length: 12 }, (_, i) => `F${i + 1}`);
const SYMBOLS = [..."~|/\\-_$&*<>{}"];

/** The quick keys plus shell extras, sent to the pane under the Terminal view (`/termkey`). Tapping must not take focus from the terminal, or the phone keyboard closes. */
export function TermKeys({ paneId }: { paneId: string }) {
  const [mods, setMods] = useState<Mods>(NO_MODS);
  const [error, setError] = useState<string | null>(null);
  const send = (body: { key: string } | { text: string }) => {
    setMods(NO_MODS);
    setError(null);
    return post(`/api/panes/${encodeURIComponent(paneId)}/termkey`, body).then(() => undefined, (err: Error) => setError(err.message));
  };
  return (
    <div className="term-keys" onMouseDown={(e) => e.preventDefault()}>
      {error && <div className="error" role="alert">{error}</div>}
      <QuickKeys mods={mods} onMods={setMods} onKey={(key) => send({ key })} />
      <div className="keys" role="toolbar" aria-label="Shell keys" data-keyboard>
        {CTRL.map(([label, key]) => <button key={key} aria-label={`Control ${key.slice(2).toUpperCase()}`} onClick={() => void send({ key })}>{label}</button>)}
        {SYMBOLS.map((s) => <button key={s} aria-label={`Type ${s}`} onClick={() => void send({ text: s })}>{s}</button>)}
        {FKEYS.map((k) => <button key={k} onClick={() => void send({ key: k })}>{k}</button>)}
      </div>
    </div>
  );
}

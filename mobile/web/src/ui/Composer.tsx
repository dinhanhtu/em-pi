import { useRef, useState } from "react";

const KEYS: [label: string, key: string, name: string][] = [
  ["Esc", "Escape", "Escape"],
  ["Tab", "Tab", "Tab"],
  ["\u2190", "Left", "Left"],
  ["\u2192", "Right", "Right"],
  ["\u23ce", "Enter", "Enter"],
  ["\u2191", "Up", "Up"],
  ["\u2193", "Down", "Down"],
  ["^C", "C-c", "Control C"],
  ["y", "y", "y"],
  ["n", "n", "n"],
];

interface Props {
  onKey: (key: string) => void;
  onSend: (text: string) => Promise<void>;
}

export function QuickKeys({ onKey }: Pick<Props, "onKey">) {
  return (
    <div className="keys" role="toolbar" aria-label="Quick keys">
      {KEYS.map(([label, key, name]) => (
        <button key={key} aria-label={name} onClick={() => onKey(key)}>{label}</button>
      ))}
    </div>
  );
}

export function Composer({ onSend }: Pick<Props, "onSend">) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);

  const send = async () => {
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    try {
      await onSend(value);
      setText("");
    } finally {
      setBusy(false);
      box.current?.focus();
    }
  };

  return (
    <form className="composer" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <textarea
        ref={box}
        rows={1}
        value={text}
        placeholder="Message the agent"
        aria-label="Message to the agent"
        enterKeyHint="send"
        autoCapitalize="off"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void send(); } }}
      />
      <button type="submit" className="primary" disabled={busy || !text.trim()}>Send</button>
    </form>
  );
}

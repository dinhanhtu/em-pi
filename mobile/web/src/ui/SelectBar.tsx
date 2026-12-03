import { CopyButton } from "./CopyButton.tsx";

const picked = (): string => {
  const text = (window.getSelection()?.toString() ?? "").trimEnd(); // "All" also takes the blank rows under the output
  if (!text) throw new Error("Select some text first.");
  return text;
};

/** Shown while the screen is paused for selecting: pick text with the phone's handles (or all of it), then copy it. */
export function SelectBar({ onAll, onDone, onError }: { onAll: () => void; onDone: () => void; onError: (message: string) => void }) {
  return (
    <div className="select-bar" role="toolbar" aria-label="Select text">
      <span className="select-hint">Paused: touch and hold text to select</span>
      <button onClick={onAll}>All</button>
      <CopyButton text={picked} onError={onError} />
      <button onClick={onDone}>Done</button>
    </div>
  );
}

import { useRef, type InputHTMLAttributes, type KeyboardEvent, type RefObject } from "react";
import { useRecent } from "../hooks.ts";
import { GhostLayer } from "./Ghost.tsx";
import { fromList, type GhostSource } from "./ghostList.ts";
import { useGhost } from "./useGhost.ts";
import "./ghostField.css";
import "./inlineGhost.css";

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "onKeyDown"> {
  value: string;
  onValue: (text: string) => void;
  /** Where the completion comes from; by default the messages sent from this phone, the same list as the pane message box. */
  source?: GhostSource;
  boxRef?: RefObject<HTMLInputElement | null>;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
}

/**
 * A one-line field that completes what is typed. Escape and Tab go to the suggestion first; any other key, and an Escape or
 * Tab with nothing suggested, reaches the caller's `onKeyDown` unchanged.
 */
export function GhostInput({ value, onValue, source, boxRef, onKeyDown, type, ...rest }: Props) {
  const own = useRef<HTMLInputElement>(null);
  const box = boxRef ?? own;
  const [sent] = useRecent();
  const ghost = useGhost(value, true, box, source ?? fromList(sent), onValue);
  const keys = (e: KeyboardEvent<HTMLInputElement>) => {
    ghost.onKeyDown(e);
    if (!e.defaultPrevented) onKeyDown?.(e);
  };
  return (
    <div className="ghost-field ghost-inline" data-search={type === "search" ? "" : undefined} data-ghost={ghost.rest && !ghost.clipped ? "" : undefined}>
      <input {...rest} ref={box} type={type} value={value} onChange={(e) => onValue(e.target.value)} onSelect={ghost.sync} onKeyDown={keys} />
      <GhostLayer line={value} ghost={ghost} />
    </div>
  );
}

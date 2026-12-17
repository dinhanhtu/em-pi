import { useRef, type RefObject, type TextareaHTMLAttributes } from "react";
import { useRecent } from "../hooks.ts";
import { GhostLayer } from "./Ghost.tsx";
import { fromList, type GhostSource } from "./ghostList.ts";
import { useGhost } from "./useGhost.ts";
import "./ghostField.css";

type Props = { value: string; onValue: (value: string) => void; boxRef?: RefObject<HTMLTextAreaElement | null>; source?: GhostSource } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange">;

/** A message textarea that completes the line from `source`, by default the messages sent from this phone (the same list as the pane message box). */
export function GhostTextarea({ value, onValue, boxRef, source, ...rest }: Props) {
  const own = useRef<HTMLTextAreaElement>(null);
  const box = boxRef ?? own; // the caller may need to focus the field
  const [recent] = useRecent();
  const ghost = useGhost(value, true, box, source ?? fromList(recent), (text) => {
    onValue(text);
    requestAnimationFrame(() => box.current?.setSelectionRange(text.length, text.length));
  });
  return (
    <div className="ghost-field">
      <textarea {...rest} ref={box} value={value} onChange={(e) => onValue(e.target.value)} onSelect={ghost.sync} onKeyDown={ghost.onKeyDown} />
      <GhostLayer line={value} ghost={ghost} />
    </div>
  );
}

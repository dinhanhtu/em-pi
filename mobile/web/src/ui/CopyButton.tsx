import { useEffect, useRef, useState } from "react";
import { copyText } from "../clipboard.ts";

/** Copies what `text()` returns; says so for a moment, or says why not. */
export function CopyButton({ text, onError, label = "Copy", className }: { text: () => string; onError: (message: string) => void; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      await copyText(text());
      setDone(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setDone(false), 1500);
    } catch (err) {
      onError((err as Error).message);
    }
  };
  return <button type="button" className={className} onClick={() => void copy()} aria-live="polite">{done ? "Copied" : label}</button>;
}

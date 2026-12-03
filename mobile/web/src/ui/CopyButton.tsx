import { useEffect, useRef, useState } from "react";
import { copyText } from "../clipboard.ts";

/** Copies what `text()` returns; says so for a moment, or says why not. */
export function CopyButton({ text, onError }: { text: () => string; onError: (message: string) => void }) {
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
  return <button onClick={() => void copy()} aria-live="polite">{done ? "Copied" : "Copy"}</button>;
}

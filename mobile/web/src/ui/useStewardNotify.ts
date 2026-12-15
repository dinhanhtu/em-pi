import { useCallback, useEffect, useRef, useState } from "react";
import { get, post } from "../api.ts";
import type { Prefs } from "./StewardTalk.tsx";

interface Setting {
  on: boolean;
}

/**
 * Whether the server writes finish and question notifications in the steward's words. It lives on the server, because the
 * app is usually closed when they fire; the model and focus chosen here are copied to it, and again when they change.
 */
export function useStewardNotify(prefs: Prefs) {
  const [on, setOn] = useState(false);
  useEffect(() => { void get<Setting>("/api/steward-notify").then((s) => setOn(s.on)).catch(() => {}); }, []);
  const push = useCallback((next: boolean) => post("/api/steward-notify", { on: next, model: prefs.model.trim(), focus: prefs.focus.trim() }).then(() => setOn(next)).catch(() => {}), [prefs.model, prefs.focus]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!on) return;
    const t = setTimeout(() => void push(true), 800);
    return () => clearTimeout(t);
  }, [prefs.model, prefs.focus]); // eslint-disable-line react-hooks/exhaustive-deps
  return { on, set: (next: boolean) => void push(next) };
}

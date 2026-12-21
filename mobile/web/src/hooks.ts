import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { get } from "./api.ts";
import { HOLD_AFTER_MS, HOLD_EVERY_MS } from "./keys.ts";
import { packDraft, pushRecent, quietMiss, unpackDraft, unpackRecent, validChoice } from "./logic.ts";
import { pollLoop } from "./pollLoop.ts";
import { landing, placeOf, rememberPlace } from "./scrollMemory.ts";

export interface Polled<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  /** The poll stopped asking: one read answered the `gone` test, so the thing asked for is gone for good. */
  stopped: boolean;
  reload: () => void;
}

/** Fetches `url` now and every `ms` while the page is visible; keeps the last good data on error. ms=0 fetches once.
 * `gone`, when given, is asked about every failed read: a read that answers it means the thing asked for is gone for
 * good, so the loop stops asking (`stopped` goes true) instead of re-arming; a refresh gives one more try. */
export function usePoll<T>(url: string | null, ms = 0, gone?: (err: unknown) => boolean): Polled<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(url !== null);
  const [stopped, setStopped] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    setStopped(false);
    if (url === null) return;
    setLoading(true);
    // Polls don't ask the dead: a read that answers `gone` ends the loop and the reader keeps showing what it has.
    // A blip (no signal, a restart) is not gone and keeps polling.
    return pollLoop<T>({
      read: () => get<T>(url),
      visible: () => document.visibilityState === "visible",
      ms,
      gone,
      quiet: quietMiss,
      onData: (next) => { setData(next); setError(null); },
      onError: setError,
      onGone: () => { setStopped(true); setLoading(false); },
      onSettled: () => setLoading(false),
    });
  }, [url, ms, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, stopped, reload };
}

const FLAG_CHANGED = "em-flag-changed";

/** A true/false setting kept in this browser. */
export function useStoredFlag(key: string, initial: boolean): [boolean, (v: boolean) => void] {
  const [value, setValue] = useState(() => {
    try {
      const stored = localStorage.getItem(key);
      return stored === null ? initial : stored === "1";
    } catch {
      return initial;
    }
  });
  // Two places can hold the same setting at once (the pane page's Settings chip and the steward it switches): a change reaches both.
  useEffect(() => {
    const on = (e: Event) => {
      const change = (e as CustomEvent<{ key: string; value: boolean }>).detail;
      if (change.key === key) setValue(change.value);
    };
    window.addEventListener(FLAG_CHANGED, on);
    return () => window.removeEventListener(FLAG_CHANGED, on);
  }, [key]);
  const set = useCallback((v: boolean) => {
    setValue(v);
    try {
      localStorage.setItem(key, v ? "1" : "0");
    } catch {}
    window.dispatchEvent(new CustomEvent(FLAG_CHANGED, { detail: { key, value: v } }));
  }, [key]);
  return [value, set];
}

/** A whole-number setting kept in this browser. */
export function useStoredInt(key: string, initial: number): [number, (v: number) => void] {
  const [value, setValue] = useState(() => {
    try {
      const n = Number(localStorage.getItem(key));
      return localStorage.getItem(key) !== null && Number.isInteger(n) ? n : initial;
    } catch {
      return initial;
    }
  });
  const set = useCallback((v: number) => {
    setValue(v);
    try {
      localStorage.setItem(key, String(v));
    } catch {}
  }, [key]);
  return [value, set];
}

/** A short text setting kept in this browser. */
export function useStoredText(key: string, initial: string): [string, (v: string) => void] {
  const [value, setValue] = useState(() => {
    try {
      return localStorage.getItem(key) ?? initial;
    } catch {
      return initial;
    }
  });
  const set = useCallback((v: string) => {
    setValue(v);
    try {
      localStorage.setItem(key, v);
    } catch {}
  }, [key]);
  return [value, set];
}

/** A fixed-choice setting kept in this browser, falling back to `initial` if a stored value is no longer offered. */
export function useStoredChoice<T extends string>(key: string, allowed: readonly T[], initial: T): [T, (v: T) => void] {
  const [raw, setRaw] = useStoredText(key, initial);
  return [validChoice(raw, allowed, initial), setRaw];
}

/** How long coming back waits for a list to grow into the place it was left at (a list that loads its rows
 * after the first paint is short for a moment, and the place is only there once the rows are). */
const PLACE_CHASE_MS = 1500;

/** Keeps your place in `box` under `key`, or rests at the top when `key` is null (`resetOnNull`: false leaves
 * another owner in charge). Returns a function that stops an active restore chase so an anchor jump wins. */
export function useScrollTarget(
  box: RefObject<HTMLElement | null>,
  key: string | null,
  { resetOnNull = true }: { resetOnNull?: boolean } = {},
): () => void {
  // A scroll event belongs to the list showing now; the effect only catches up with a new key after the paint.
  const held = useRef(key);
  held.current = key;
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (key === null) {
      if (resetOnNull) el.scrollTop = 0;
      return;
    }
    const saved = placeOf(key);
    // A place you came back to is a place you are still using: stamp it again, so a visit that ends without a
    // single scroll still hands the next visit the same place.
    if (saved > 0) rememberPlace(key, saved);
    let chasing = saved > 0;
    let frame = 0;
    const since = Date.now();
    const onScroll = () => {
      if (!chasing && held.current) rememberPlace(held.current, el.scrollTop);
    };
    const takeOver = () => {
      chasing = false;
      cancelAnimationFrame(frame);
    };
    stop.current = takeOver;
    const step = () => {
      if (!chasing) return;
      // Set the place, not "the further of the two": the reused element may still be holding another, longer
      // list's position, and that is not where this list was left.
      const want = landing(saved, el.scrollHeight, el.clientHeight);
      el.scrollTop = want;
      // A list whose rows have not all arrived is too short for the place; keep pulling until it holds it, until
      // the wait runs out — a list that stayed shorter than the place (rows gone since) is left at its bottom.
      if (want >= saved || el.scrollTop >= saved || Date.now() - since > PLACE_CHASE_MS) chasing = false;
      else frame = requestAnimationFrame(step);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("wheel", takeOver, { passive: true });
    el.addEventListener("touchstart", takeOver, { passive: true });
    if (chasing) step();
    else el.scrollTop = 0;
    return () => {
      stop.current = null;
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("wheel", takeOver);
      el.removeEventListener("touchstart", takeOver);
      cancelAnimationFrame(frame);
    };
  }, [box, key, resetOnNull]);
  return useCallback(() => stop.current?.(), []);
}

/** Keeps your place in a scrollable list: the returned ref goes on the element that scrolls, `key` names the list.
 * Scrolling is remembered; coming back pulls the list down to that place again and keeps pulling while its rows
 * arrive, until the place is reached, the wait runs out, or the person touches or wheels the list themselves —
 * their scroll always wins over a place. A list nobody scrolled starts at the top, even when the browser is still
 * holding another list's position in the same element. */
export function useScrollPlace(key: string): RefObject<HTMLElement | null> {
  const box = useRef<HTMLElement | null>(null);
  useScrollTarget(box, key);
  return box;
}

/** A message being written, kept on this phone under `key` so leaving the pane or closing the app does not lose it. */
export function useDraft(key: string | undefined): [string, (v: string | ((old: string) => string)) => void] {
  const [text, setText] = useState(() => {
    try {
      return key ? unpackDraft(localStorage.getItem(key), Date.now()) : "";
    } catch {
      return "";
    }
  });
  const latest = useRef(text);
  const set = useCallback((v: string | ((old: string) => string)) => {
    const next = typeof v === "function" ? v(latest.current) : v;
    latest.current = next;
    setText(next);
    if (!key) return;
    try {
      const raw = packDraft(next, Date.now());
      if (raw === null) localStorage.removeItem(key);
      else localStorage.setItem(key, raw);
    } catch {}
  }, [key]);
  return [text, set];
}

const RECENT_KEY = "sent-recent";

function readRecent(key: string): string[] {
  try {
    return unpackRecent(localStorage.getItem(key));
  } catch {
    return [];
  }
}

/** The messages sent from this phone lately (any pane), newest first, a way to add one, and a way to forget them all. `key` keeps another list, such as shell commands. */
export function useRecent(key = RECENT_KEY): [string[], (text: string) => void, () => void] {
  const [list, setList] = useState(() => readRecent(key));
  const latest = useRef(list);
  // A key that arrives late (a list kept per project, known once the project loads) swaps the list; declared before any caller's effect so that effect adds to the new one.
  const shown = useRef(key);
  useEffect(() => {
    if (shown.current === key) return;
    shown.current = key;
    latest.current = readRecent(key);
    setList(latest.current);
  }, [key]);
  const add = useCallback((text: string) => {
    const next = pushRecent(latest.current, text);
    latest.current = next;
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
    setList(next);
  }, [key]);
  const clear = useCallback(() => {
    latest.current = [];
    try {
      localStorage.removeItem(key);
    } catch {}
    setList([]);
  }, [key]);
  return [list, add, clear];
}

/** Pointer and click props that make a button keep sending `key` while it is held, like a held keyboard key.
 * A tap is unchanged (one send on release); holding past HOLD_AFTER_MS starts one send every HOLD_EVERY_MS,
 * and those repeats stand in for the send the release click would make. Letting go, sliding off, or the
 * browser taking the gesture (a scroll) stops the repeat. */
export function useKeyHold(send: (key: string) => void) {
  const sending = useRef(send);
  sending.current = send;
  const held = useRef<{ after?: ReturnType<typeof setTimeout>; every?: ReturnType<typeof setInterval>; repeated: boolean }>({ repeated: false });
  const stop = () => {
    clearTimeout(held.current.after);
    clearInterval(held.current.every);
    held.current.after = held.current.every = undefined;
  };
  useEffect(stop, []);
  return (key: string) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return;
      stop();
      held.current.repeated = false;
      held.current.after = setTimeout(() => {
        held.current.repeated = true;
        sending.current(key);
        held.current.every = setInterval(() => sending.current(key), HOLD_EVERY_MS);
      }, HOLD_AFTER_MS);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onClick: () => {
      if (held.current.repeated) {
        held.current.repeated = false;
        return;
      }
      sending.current(key);
    },
  });
}

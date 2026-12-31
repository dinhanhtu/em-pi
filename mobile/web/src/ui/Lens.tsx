import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useStoredText } from "../hooks.ts";
import { LensIcon } from "./icons.tsx";
import "./lens.css";

const ZOOMS = [2, 3];
const HEIGHT = 88;
const WIDTH = 0.96;
const CHIPS_HEIGHT = 36;
const CHIPS_GAP = 8;
const DRAG_PX = 6;
const REFRESH_MS = 200;
const DOT = 40;
const DOT_MARGIN = 10;

/** The page as it is now, copied into `world`; the copy holds the things a copy of the markup alone loses (scroll places, typed values). */
function refreshCopy(world: HTMLElement) {
  const root = document.getElementById("root");
  if (!root) return;
  const copy = root.cloneNode(true) as HTMLElement;
  const from = root.querySelectorAll("*");
  const to = copy.querySelectorAll("*");
  const scrolled: [Element, number, number][] = [];
  from.forEach((el, i) => {
    const twin = to[i];
    if (!twin) return;
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) (twin as typeof el).value = el.value;
    if (el.scrollTop || el.scrollLeft) scrolled.push([twin, el.scrollTop, el.scrollLeft]);
  });
  // Fixed bars are placed against the world (a transformed box), so the copy sits where the page sits in the window.
  const at = root.getBoundingClientRect();
  Object.assign(copy.style, { position: "absolute", left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px`, height: `${at.height}px` });
  world.replaceChildren(copy);
  for (const [el, top, left] of scrolled) {
    el.scrollTop = top;
    el.scrollLeft = left;
  }
}

/** Keeps the copy in step with the page: its markup changing, anything scrolling (but not the copy's own scrolling), the window resizing. */
function useLiveCopy(world: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = world.current;
    const root = document.getElementById("root");
    if (!el || !root) return;
    let timer = 0;
    const refresh = () => {
      timer = 0;
      refreshCopy(el);
    };
    const soon = () => {
      if (!timer) timer = window.setTimeout(refresh, REFRESH_MS);
    };
    const onScroll = (e: Event) => !(e.target instanceof Node && el.contains(e.target)) && soon();
    refresh();
    const watch = new MutationObserver(soon);
    watch.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", soon);
    return () => {
      window.clearTimeout(timer);
      watch.disconnect();
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", soon);
    };
  }, [world]);
}

/** "12:300" — how far the pill's left edge and its top edge are from the screen's. */
function parsePill(saved: string): { left: number; top: number } | null {
  const m = /^(-?\d+):(\d+)$/.exec(saved);
  return m ? { left: Number(m[1]), top: Number(m[2]) } : null;
}

function Pill({ onClose }: { onClose: () => void }) {
  const [saved, save] = useStoredText("lens-pos", "");
  const [live, setLive] = useState<{ left: number; top: number } | null>(null);
  const [, resized] = useState(0);
  const [savedZoom, saveZoom] = useStoredText("lens-zoom", "");
  const zoom = ZOOMS.find((z) => String(z) === savedZoom) ?? ZOOMS[0]!;
  const world = useRef<HTMLDivElement>(null);
  const grab = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const moved = useRef(false);
  useLiveCopy(world);
  useEffect(() => {
    const on = () => resized((n) => n + 1);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);

  const width = window.innerWidth * WIDTH;
  // The pill's window stays on the screen; dragged further, what it shows keeps moving until the lens looks at the screen's very edge.
  const clampLeft = (left: number) => Math.max(0, Math.min(left, window.innerWidth - width));
  const past = (width / 2) * (1 - 1 / zoom);
  const clampFocusLeft = (left: number) => Math.max(-past, Math.min(left, window.innerWidth - width + past));
  const clampTop = (top: number) => Math.max(8, Math.min(top, window.innerHeight - HEIGHT - 8));
  const pastY = 8 + (HEIGHT / 2) * (1 - 1 / zoom);
  const clampFocusTop = (top: number) => Math.max(8 - pastY, Math.min(top, window.innerHeight - HEIGHT - 8 + pastY));
  const rest = parsePill(saved);
  const at = live ?? { left: rest?.left ?? (window.innerWidth - width) / 2, top: rest?.top ?? window.innerHeight / 2 - HEIGHT / 2 };
  const focusLeft = clampFocusLeft(at.left);
  const left = clampLeft(focusLeft);
  const focusTop = clampFocusTop(at.top);
  const top = clampTop(focusTop);
  // What is under the middle of the lens is drawn at its middle, `zoom` times larger.
  const shift = `translate(${width / 2 - zoom * (focusLeft + width / 2)}px, ${HEIGHT / 2 - zoom * (focusTop + HEIGHT / 2)}px) scale(${zoom})`;
  // The zoom buttons sit outside the pill, under it or, at the screen's bottom, over it.
  const chipsTop = top + HEIGHT + CHIPS_GAP + CHIPS_HEIGHT <= window.innerHeight ? top + HEIGHT + CHIPS_GAP : top - CHIPS_GAP - CHIPS_HEIGHT;
  const moveTo = (e: PointerEvent, from: { x: number; y: number; left: number; top: number }) => ({ left: clampFocusLeft(from.left + e.clientX - from.x), top: clampFocusTop(from.top + e.clientY - from.y) });

  const handlers = {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      grab.current = { x: e.clientX, y: e.clientY, left: focusLeft, top: focusTop };
      moved.current = false;
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e: PointerEvent) {
      const from = grab.current;
      if (!from) return;
      if (!moved.current && Math.hypot(e.clientX - from.x, e.clientY - from.y) < DRAG_PX) return;
      moved.current = true;
      setLive(moveTo(e, from));
    },
    onPointerUp() {
      const was = moved.current;
      grab.current = null;
      if (!was) return onClose();
      if (live) save(`${Math.round(live.left)}:${Math.round(live.top)}`);
      setLive(null);
    },
    onPointerCancel() {
      grab.current = null;
      setLive(null);
    },
  };
  return (
    <>
      <div className="lens-pill" role="img" aria-label="Magnifier: drag to move it, tap to put it away" style={{ left, top, width, height: HEIGHT }} {...handlers}>
        <div ref={world} className="lens-world" inert style={{ width: window.innerWidth, height: window.innerHeight, transform: shift }} />
      </div>
      <div className="lens-zooms" role="group" aria-label="Magnifier zoom" style={{ left: left + width / 2, top: chipsTop, height: CHIPS_HEIGHT }}>
        {ZOOMS.map((z) => (
          <button key={z} className={z === zoom ? "on" : ""} aria-pressed={z === zoom} data-track={`Lens ${z}x`} onClick={() => saveZoom(String(z))}>
            {z}×
          </button>
        ))}
      </div>
    </>
  );
}

/** "r:300" — the side the button rests on and how far its top edge is below the screen's top. */
function parseDot(saved: string): { side: "l" | "r"; top: number } | null {
  const m = /^([lr]):(\d+)$/.exec(saved);
  return m ? { side: m[1] as "l" | "r", top: Number(m[2]) } : null;
}

/** Keeps the button on the screen and out of the top bar and the bottom row if the window got smaller since it was placed. */
const clampDot = (top: number): number => Math.max(96, Math.min(top, window.innerHeight - DOT - 150));

/**
 * The round button. It rests at the left edge at mid-height, where no bar, back button or chip is, and can be dragged
 * anywhere; it lets go on the nearer side and remembers the place.
 */
function Dot({ onOpen }: { onOpen: () => void }) {
  const [saved, save] = useStoredText("lens-dot", "");
  const [live, setLive] = useState<{ x: number; top: number } | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);
  const rest = parseDot(saved) ?? { side: "l" as const, top: window.innerHeight * 0.45 };
  const place = (e: PointerEvent) => ({ x: e.clientX, top: clampDot(e.clientY - DOT / 2) });
  let style: CSSProperties;
  if (live) style = { left: live.x - DOT / 2, right: "auto", top: live.top };
  else if (rest.side === "l") style = { left: `calc(${DOT_MARGIN}px + var(--safe-left))`, top: clampDot(rest.top) };
  else style = { left: "auto", right: `calc(${DOT_MARGIN}px + var(--safe-right))`, top: clampDot(rest.top) };
  return (
    <button
      className="lens-dot"
      data-track="Lens open"
      aria-label="Open the magnifier"
      style={style}
      onPointerDown={(e) => {
        start.current = { x: e.clientX, y: e.clientY };
        moved.current = false;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const from = start.current;
        if (!from) return;
        if (!moved.current && Math.hypot(e.clientX - from.x, e.clientY - from.y) < DRAG_PX) return;
        moved.current = true;
        setLive(place(e));
      }}
      onPointerUp={(e) => {
        start.current = null;
        if (!moved.current) return;
        const { x, top } = place(e);
        save(`${x < window.innerWidth / 2 ? "l" : "r"}:${Math.round(top)}`);
        setLive(null);
      }}
      onPointerCancel={() => {
        start.current = null;
        setLive(null);
      }}
      onClick={() => {
        // The click a drag ends with is not a tap.
        if (moved.current) moved.current = false;
        else onOpen();
      }}
    >
      <LensIcon />
    </button>
  );
}

/**
 * A magnifier over the app. Put away it is a small round button at the screen's edge, clear of the bars; opened it is a
 * pill 96% of the screen wide that shows what is under it at 2x or 3x (buttons beside it), drags anywhere, and goes away again on a tap.
 * It draws a live copy of the page rather than the page itself, so the page under it keeps working while it is in use.
 */
export function Lens() {
  const [open, setOpen] = useState(false);
  return createPortal(open ? <Pill onClose={() => setOpen(false)} /> : <Dot onOpen={() => setOpen(true)} />, document.body);
}

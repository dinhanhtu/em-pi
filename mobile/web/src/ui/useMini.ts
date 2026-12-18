import { useEffect, useState } from "react";
import { useStoredChoice } from "../hooks.ts";
import { MINI_MODES, type MiniMode, miniActive, miniAuto, nextMode } from "../mini.ts";

/** True on a desktop (mouse/trackpad). A phone or tablet reports a coarse pointer, so it never auto-compacts. */
function isDesktop(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(pointer: fine)").matches === true;
}

function smallWindow(): boolean {
  return typeof window !== "undefined" && miniAuto(true, window.innerWidth, window.innerHeight);
}

/**
 * The compact pane layout. Follows the window size on a desktop by default; the returned `cycle` pins it on,
 * then off, then back to following. The stored choice is per browser, so a resized desktop keeps your pick.
 */
export function useMini(): { mini: boolean; mode: MiniMode; cycle: () => void } {
  const [mode, setMode] = useStoredChoice<MiniMode>("pane-mini", MINI_MODES, "auto");
  const [auto, setAuto] = useState(smallWindow);
  useEffect(() => {
    const check = () => setAuto(smallWindow());
    check();
    window.addEventListener("resize", check);
    // A window can gain or lose a mouse without resizing (e.g. a tablet dock); re-evaluate the desktop gate too.
    const mq = window.matchMedia?.("(pointer: fine)");
    mq?.addEventListener?.("change", check);
    return () => {
      window.removeEventListener("resize", check);
      mq?.removeEventListener?.("change", check);
    };
  }, []);
  const mini = miniActive(mode, auto && isDesktop());
  return { mini, mode, cycle: () => setMode(nextMode(mode, mini)) };
}

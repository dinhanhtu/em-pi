import { useEffect, useRef, type RefObject } from "react";

/**
 * For a screen whose top bar, quota strip, bottom nav and PC status strip float over the list: tells the CSS how tall each is,
 * so the list can start below the top bars and end above the bottom bars. `screen` changes when the bars are mounted again
 * (the ref is empty while another screen is open). Put the returned ref on the `.app.floating` element.
 */
export function useBarInsets(screen = ""): RefObject<HTMLDivElement | null> {
  const app = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = app.current;
    const root = el?.parentElement;
    if (!el || !root) return;
    const height = (host: HTMLElement, sel: string) => host.querySelector<HTMLElement>(`:scope > ${sel}`)?.offsetHeight ?? 0;
    const update = () => {
      const topH = height(el, ".topbar");
      el.style.setProperty("--bar-top", `${topH}px`);
      root.style.setProperty("--bar-top", `${topH}px`);
      const sysH = height(root, ".system-bar");
      const nav = el.querySelector<HTMLElement>(":scope > .bottom-nav");
      // The dock floats above the PC strip, so what it covers is its height plus the gap it keeps below it.
      const gap = nav ? Math.max(0, (parseFloat(getComputedStyle(nav).bottom) || 0) - sysH) : 0;
      const navH = `${(nav?.offsetHeight ?? 0) + gap}px`;
      el.style.setProperty("--bar-bottom", navH);
      root.style.setProperty("--bar-bottom", navH); // the steward bubble sits beside .app, not inside it
      root.style.setProperty("--quota-h", `${height(root, ".quota-bar:not(.system-bar)")}px`);
      root.style.setProperty("--sys-h", `${sysH}px`);
    };
    const sizes = new ResizeObserver(update);
    // The strips are not there until their numbers arrive, so a bar added later must be measured too.
    const watch = () => {
      sizes.disconnect();
      for (const bar of root.querySelectorAll(":scope > .quota-bar, :scope > .app > .topbar, :scope > .app > .bottom-nav")) sizes.observe(bar);
      update();
    };
    const added = new MutationObserver(watch);
    added.observe(root, { childList: true });
    watch();
    return () => {
      sizes.disconnect();
      added.disconnect();
      root.style.removeProperty("--bar-top");
      root.style.removeProperty("--bar-bottom");
      root.style.removeProperty("--quota-h");
      root.style.removeProperty("--sys-h");
    };
  }, [screen]);
  return app;
}

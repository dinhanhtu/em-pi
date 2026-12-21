import { useEffect, useRef, type RefObject } from "react";

/**
 * For a screen whose top bar (and bottom nav) float over the list: tells the CSS how tall they are, and how tall the quota strip
 * under them is, so the list can start below the one and end above the others. `screen` changes when the bars are mounted again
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
      el.style.setProperty("--bar-top", `${height(el, ".topbar")}px`);
      el.style.setProperty("--bar-bottom", `${height(el, ".bottom-nav")}px`);
      root.style.setProperty("--quota-h", `${height(root, ".quota-bar")}px`);
    };
    const sizes = new ResizeObserver(update);
    // The quota strip is not there until its numbers arrive, so a bar added later must be measured too.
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
      root.style.removeProperty("--quota-h");
    };
  }, [screen]);
  return app;
}

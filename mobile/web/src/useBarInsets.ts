import { useEffect, type RefObject } from "react";

/** Tells the CSS how tall the floating top and bottom bars are, so the list can start below the one and end above the other. */
/** `screen` changes when the bars are mounted again (the ref is empty on the screens that have no floating bars). */
export function useBarInsets(app: RefObject<HTMLElement | null>, screen: string): void {
  useEffect(() => {
    const el = app.current;
    if (!el) return;
    const set = (sel: string, name: string) => {
      const bar = el.querySelector<HTMLElement>(`:scope > ${sel}`);
      if (bar) el.style.setProperty(name, `${bar.offsetHeight}px`);
    };
    const update = () => (set(".topbar", "--bar-top"), set(".bottom-nav", "--bar-bottom"));
    update();
    const ro = new ResizeObserver(update);
    for (const bar of el.querySelectorAll(":scope > .topbar, :scope > .bottom-nav")) ro.observe(bar);
    return () => ro.disconnect();
  }, [app, screen]);
}

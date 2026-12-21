import { useLayoutEffect, type RefObject } from "react";

// `field-sizing: content` (what the message boxes use to grow with their text) is missing from older WebViews, where a box
// stays one row high and a long message scrolls out of sight inside it. Without it the height is set from the text instead.
const native = typeof CSS !== "undefined" && CSS.supports("field-sizing", "content");

export function useAutosize(box: RefObject<HTMLTextAreaElement | null>, text: string): void {
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || native) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`; // the border is outside scrollHeight; the CSS max-height still caps it
  }, [box, text]);
}

import { useEffect, type Dispatch, type RefObject, type SetStateAction } from "react";
import { findLine, firstErrorLine, type LineRef } from "../consoleLogic.ts";

/** A run whose output is to be scrolled to a line: a marked one, else its first error; `n` makes asking again for the same run act again. */
export interface LineJump { id: string; n: number; mark?: LineRef }

/** Scrolls the log to the wanted line once the run's output is drawn, and tints it where the browser has the highlight API. */
export function useLineJump(jump: LineJump | null, log: RefObject<HTMLDivElement | null>, setSent: Dispatch<SetStateAction<string | null>>): void {
  useEffect(() => {
    if (!jump) return;
    const sec = log.current?.querySelector<HTMLElement>(`section[data-run="${jump.id}"]`);
    const pre = sec?.querySelector("pre");
    const hit = pre && (jump.mark ? findLine(pre.textContent ?? "", jump.mark) : firstErrorLine(pre.textContent ?? ""));
    if (!sec || !pre || !hit) return setSent(jump.mark ? "That line is no longer in this output." : "No line in this output reads like an error.");
    // The text nodes are cut at every colour and match, so the line's ends are found by counting through them.
    const walker = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let seen = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const len = node.nodeValue?.length ?? 0;
      if (seen <= hit.start && hit.start < seen + len) range.setStart(node, hit.start - seen);
      if (seen < hit.end && hit.end <= seen + len) { range.setEnd(node, hit.end - seen); break; }
      seen += len;
    }
    sec.scrollIntoView({ block: "start" });
    pre.scrollTop += range.getBoundingClientRect().top - pre.getBoundingClientRect().top - pre.clientHeight / 3;
    // Where the browser has the highlight API, the line is tinted so it can be told from its neighbours.
    const reg = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights;
    const Hl = (globalThis as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
    if (reg && Hl) {
      reg.delete(jump.mark ? "err-line" : "mark-line");
      reg.set(jump.mark ? "mark-line" : "err-line", new Hl(range));
    }
  }, [jump]);
  useEffect(() => () => void ["err-line", "mark-line"].forEach((n) => (CSS as unknown as { highlights?: Map<string, unknown> }).highlights?.delete(n)), []);
}

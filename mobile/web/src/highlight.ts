import { matchOffsets } from "./match.ts";

const SKIP = "button, time, script, style";

/** One Range per occurrence of `query` in the text of `root`, in reading order. A match cut by an element boundary (bold in the middle of a word) is not found. */
export function findRanges(root: Element, query: string): Range[] {
  const ranges: Range[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    for (const [s, e] of matchOffsets(n.textContent ?? "", query)) {
      const r = new Range();
      r.setStart(n, s);
      r.setEnd(n, e);
      ranges.push(r);
    }
  }
  return ranges;
}

export const canHighlight = (): boolean => typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";

/** Paints the matches, and the current one on top of them. Pass no ranges to clear. */
export function paint(ranges: Range[], current: number): void {
  if (!canHighlight()) return;
  CSS.highlights.delete("search-match");
  CSS.highlights.delete("search-current");
  if (ranges.length === 0) return;
  const all = new Highlight(...ranges);
  all.priority = 0;
  CSS.highlights.set("search-match", all);
  const now = ranges[current];
  if (now) {
    const top = new Highlight(now);
    top.priority = 1;
    CSS.highlights.set("search-current", top);
  }
}

/** Opens the closed sections (a tool group, a result) around a match so it can be seen, then brings it to the middle of the view. */
export function reveal(range: Range): void {
  const from = range.startContainer.parentElement;
  for (let d = from?.closest("details"); d; d = d.parentElement?.closest("details")) d.open = true;
  from?.scrollIntoView({ block: "center", behavior: "auto" });
}

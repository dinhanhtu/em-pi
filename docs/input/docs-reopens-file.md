# Docs reopens the file you were reading

Backlog row MB in `mobile-next-features.md`.

Seen in `usage.jsonl`: one sitting went Open a doc, `‹ Files`, Open a doc, `‹ Files`, Open a doc. The Docs tab is a component that
Git unmounts on Changes or History and on leaving the screen, so a document read, a change staged, the document had to be found again.

Built: `web/src/docMemory.ts` keeps the open file per Git base in `localStorage` for the same half hour a list's scroll place is kept
(`PLACE_FRESH_MS`), 20 projects at most. `‹ Files` forgets it.

Not done: the scroll position inside the document. A document is plain page content, so `useScrollMemory` could hold it, but the
headings and `#anchor` jumps move the page on their own and would need to win over a restored place; worth a row of its own if it is missed.

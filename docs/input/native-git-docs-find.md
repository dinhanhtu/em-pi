# Find a word in a doc in the native Git screen

## Problem
`android/README.md` listed "find in a file" of a doc as left on the dashboard. A long plan read in the native Docs tab could only be searched by leaving for the web page, whose *Find in this file* bar (row MJ) marks every match and steps between them.

## Goal
A doc of 3000 characters or more shows a "Find in this file" box above its text, as on the web. Typing a word marks every match (any case) in the page and scrolls to the first; the bar below the box says "word · 2 of 7", or "none", steps to the next or previous match (wrapping round at both ends), and clears the box.

## Scope
- `GitDocFind` reuses the transcript's `PaneTxMarks` (marking, stepping, scrolling) and `PaneTxMarkBar`; both now take the sentence for "no match" ("none loaded" in a transcript, "none" here) and `PaneTxMarks` can scroll to its current match and tell its owner when it was cleared.
- A match in a folded callout is not marked until the callout is opened: opening or folding one searches the page again (`PaneReplyRender.callout`).
- `GitDocsLogic.findable` decides when the box is offered, tested in `GitDocsLogicTest`; `PollingScreen.scroller` hands the screen's scroll view to the box.

## Constraints
- No new endpoint, no new dependency.
- Not carried over: links between docs, diagram pages, remembering the open doc. Searches typed here are not kept as recent ones.

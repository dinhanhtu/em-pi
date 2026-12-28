# The contents list of a doc in the native Git screen

## Problem
`android/README.md` listed "the contents" of a doc as left on the dashboard. A long plan read in the native Docs tab had to be scrolled by hand; the web page has a Contents fold that jumps to a heading.

## Goal
A doc with 4 or more headings shows a "Contents (n)" button above its text. It folds a list of the headings, indented by level; a tap scrolls the Git screen to that heading and leaves the list open, as on the web.

## Scope
- `PaneReplyRender` reports each heading's level, plain text and view as it draws it (`heads`); `GitDocs` builds the list from that, so an entry always matches a drawn heading, callout headings included.
- `PollingScreen.scrollTo` scrolls the column to a view; a heading inside a folded callout lands on the callout.
- `GitDocsLogic.headingText` and `indent`, tested in `GitDocsLogicTest`. Entries are named "Jump to a heading" in the usage log.

## Constraints
- No new endpoint, no new dependency.
- Not carried over: find in a file, links between docs, diagram pages, remembering the open doc.

# Links between files in the native Docs tab

## Problem
A project Markdown file often links to another one (`[plan](docs/plan.md#goals)`) or to its own headings (`[top](#intro)`).
The dashboard's Docs opens them; the Android Docs page shows the raw `[text](path)`.

## Goal
Same behaviour as the web (`markdown.ts` `resolveDocLink`, `anchorOf`, `outline`; `Markdown.tsx` `FILE_LINK`):
- `#anchor`: scroll to that heading of the open file.
- A relative path that is one of the listed Markdown files: open it, at its anchor when given, else at its top.
- Any other relative path: show only the label.
- Anchors are GitHub-style slugs; repeated headings get `-1`, `-2`.

## Scope
Only the Docs page (`PaneReplyRender.docs(...)` is off everywhere else). Diagram pages stay on the dashboard.

## Constraints
No new dependency; files stay near 200 lines (`GitDocs` page drawing moved to `GitDocsPage`); tests in `DocLinksTest`.

# The Docs tab in the native Git screen

## Problem
`android/README.md` listed the Git screen's Docs tab as left on the dashboard. To read a project's README or a plan from the phone you left the native screen for the web page.

## Goal
The native Git screen has a third tab, Docs, like the web `GitDocs.tsx`: the project's Markdown files (a filter once there are more than 8), and a tap reads one file as a page, with a back button, its path and Copy text. The tab is remembered with Changes and History.

## Scope
- `GitDocs` draws the list and the page; `GitDocsLogic` reads `GET /api/panes/<id>/git/docs` and `.../git/doc?path=`, splits out diagram pages, filters by words and names the remembered tab; `GitTabs` draws the tab row.
- The page uses the reply's Markdown view, so text is selectable and the note "Cut at 200 KB." shows for a long file.
- Diagram `.html` pages stay on the dashboard; the list says how many, and the screen's foot button opens it.

## Constraints
- No new endpoint, no new dependency.
- Not carried over: the contents list, find in a file, links between docs, remembering which doc was open, and the commit message's ghost autocomplete and "ask the agent".

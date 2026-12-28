# Path and date filters in the native Git History

## Problem
`android/README.md` listed the History tab's file/folder and date filters as left on the dashboard. On the phone you could only search messages and authors, so "what changed in this folder last week" meant leaving the native screen.

## Goal
The native History tab narrows the log like the web `GitLogFilters.tsx` and the text client: words, a file or folder, a first and last day, and Clear filters. Paging ("Older commits") keeps the filter.

## Scope
- `GitHistoryFilters` draws the fields and fires after a 300 ms pause; `GitLogFilter` holds them, builds the `q`, `path`, `since` and `until` query tail of `GET /api/panes/<id>/git/log` and checks the days the way `mobile/git-log-filter.ts` does.
- A day still being typed waits quietly; a whole one that is not a real day, or a first day after the last, shows the server's sentence and keeps the last good list.

## Constraints
- No new endpoint, no new dependency. Whether the path exists is left to git (an empty list says "No commits match these filters.").

# Autocomplete in the native Git commit box

## Problem
`android/README.md` listed the commit message's ghost autocomplete as not carried over. The web's commit box (`GitCommit`, `GhostTextarea`, `commitSubjects`) finishes what is typed from the repository's own recent commit subjects; the phone's box did not, so each message was typed in full and in a style that might not match the repo's.

## Goal
The commit message box on the native Git page completes like the web's: grey text after the caret and a line under the field to tap, taken from the newest commit subject of that repository that continues the text.

## Scope
- `GitCommitBox` uses `GhostBox` (with its grammar check, as the box had) and feeds it through `PaneKeysHistory`, now given a route and a list name, so the shell box and the commit box share one pause-then-ask ghost.
- The base path of the pane's git routes reaches the box through `GitChangesTab` from `GitScreen`.

## Constraints
- Existing endpoint `GET /api/panes/<id>/git/subjects`; no new endpoint, no new dependency.
- Sent messages do not complete a commit message; only the repository's subjects do.
- "Ask the agent" for the commit message stays on the dashboard.

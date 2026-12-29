# Autocomplete in the native Console command box

## Problem
`android/README.md` listed the Console's ghost autocomplete as not carried over. The web's command box (`ConsoleView`, `useGhost`, `shellHistory`) finishes what is typed from the host's zsh history; the phone's box did not, so a long command that had been run before was typed in full, or reached only by stepping through this folder's runs with the arrows.

## Goal
The command box of the native Console (global and a pane's own) completes like the web's: grey text after the caret and a line under the field to tap, taken from the newest line of the host's zsh history that continues the text.

## Scope
- `ConsoleBox` builds its command field with `GhostBox` and feeds it through `PaneKeysHistory` (route `/api/console/history`, list `commands`), the same pause-then-ask ghost the pane's shell box uses.
- The box is a shell line, not prose: no capital after a full stop and no word suggestions, so a history match, which is case-sensitive, is not broken by the keyboard.

## Constraints
- Existing endpoint `GET /api/console/history`; no new endpoint, no new dependency.
- Messages sent from this phone do not complete a command; only the history does. The grammar check stays on the answer box only.
- The terminal view, find in the output, share links, labels and uploads stay on the dashboard.

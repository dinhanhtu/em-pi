# Autocomplete in the native Tasks note box

## Problem
`android/README.md` listed the note box's autocomplete as not carried over. The web's task note box (`TaskDetailView`, `GhostTextarea`) finishes what is typed from the messages sent lately; the phone's did not, so a note had to be typed in full.

## Goal
The "Add a note" box of an open task in the native Tasks screen completes like the message box: grey text after the caret and a line under the field to tap.

## Scope
- `TaskPanel.noteBox` uses `GhostBox` (the field behind the phone's other boxes) in place of a bare `ComposeField`.

## Constraints
- No new endpoint, no new dependency, no grammar check (the web's note box has none).

# Find in the output of the native Console

## Problem
`android/README.md` listed "find in the output" as not carried over. The web Console (`ConsoleView`, `findAll`, `keepLines`) has a Find bar over the runs' output; on the phone a long build log could only be read by scrolling or by leaving for the dashboard.

## Goal
A Find button in the native Console header opens a bar that searches every run's output that is not folded, as the web does.

## Scope
- `ConsoleFind` holds the search (query, "Only", current match) and draws nothing itself; it reuses `PaneTermFindBar` (hint and a tool slot added) and `PaneTermFind` for the marks.
- `ConsoleRunCard` gets a `ConsoleFind.Look` and marks the matches in the run's output; "Only" keeps the matching lines with their colours.
- The current match is scrolled into view after typing or stepping, not on each poll.

## Constraints
- No new endpoint or dependency; the whole output is searched once "Show all output" has fetched it, else the tail the list carries.
- Terminal view, share links, labels and uploads stay on the dashboard.

# The native Console's terminal

## Problem
The native Console (global, and a pane's own) was the one page whose More chip still sent the phone to the dashboard: "Terminal on the dashboard". A command that asks something, as `sudo` does, cannot be answered in the log, so the phone had to leave the app's pages for a browser view.

## Goal
Terminal in the Console's More chip opens a real shell in the Console's folder on the native pane page, which already draws a shell pane's screen with its key pad and input line.

## Scope
- `ConsoleShell` asks `POST /api/projects/open {name}` (the same call the web's `ConsoleTerminal` makes) and hands the new pane to the pane page.
- The project is the chosen folder on the global Console, and on a pane's Console the `project` the listing names, else the last part of its `cwd` (the web's `projectOf`). `ConsoleLogic.Listing` now keeps `project`.
- One shell per project is kept while the app lives. A tap first reads one line of that shell's screen; a pane that is gone is replaced by a new one, as the web does.
- A second tap while the shell opens does nothing; a failure is said under the header.

## Constraints
- No new endpoint, no new dependency; files stay near 200 lines (the logic is in `ConsoleShell`, not in the 300-line `ConsoleScreen`).
- Tests in `ConsoleShellTest`.
- Not run on a phone; the shell opening a real window was not tried.

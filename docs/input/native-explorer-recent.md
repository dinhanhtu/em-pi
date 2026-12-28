# Recent files in the native Explorer

## Problem
The web Explorer keeps the last files opened in a project and offers them from a "Recent" chip. The native Explorer left it on the dashboard, so going back to a file from yesterday means walking the folders or searching again.

## Goal
A folder page shows a "Recent" chip when the project has files opened before; it lists up to 5, and tapping one opens it (in its own folder, as a pick from Changed or Newest does).

## Scope
- The list is kept per project root (`explorer-recent-<root>`, newest first, no duplicate, at most 20 as the web's `RECENT_MAX`), in the app's own preferences. Opening a file puts it first. Before the root is known nothing is read or written.
- A file name two recent files share shows with its folder, as on the web (`ExplorerLogic.recentLabels`, web `recentFileChips`).
- `ExplorerRecent` (chip and list), hooked into `ExplorerFolderPane`; `ExplorerScreen` records the opened file.
- Not carried over: the activity strip over a folder. The chip sits on a row of its own above Changed/Sort/Newest instead of leading that row.

## Constraints
No new route, no new dependency. `recentLabels` unit-tested in `ExplorerLogicTest`.

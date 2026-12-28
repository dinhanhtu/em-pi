# Activity strip over a folder in the native Explorer

## Problem
`android/README.md` listed the activity strip over a folder as the last piece of the Explorer left on the dashboard. On the phone you could not see, while browsing a project's files, whether the pane's agent was still running, in which tool, or what its sub-agents and background jobs were doing.

## Goal
A folder page in the native Explorer shows the pane's activity strip (web `ExplorerView.tsx` / `ActivityStrip.tsx`): the half-hour track, the tool in progress or a summary, background jobs with progress and spawned sub-agents. It is the strip the native pane card already draws (`PaneHeadActivity`).

## Scope
- `ExplorerActivity` reads `/api/panes` with each folder poll (10 s) and gives the open pane's entry to `PaneHeadActivity`; it sits above the filter in `ExplorerFolderPane`.
- Hidden when the pane has nothing to show or is gone; not shown over an opened file (as the web).

## Constraints
- No new endpoint, no new dependency. A failed read leaves the strip as it was; the folder's own read reports an unreachable server.

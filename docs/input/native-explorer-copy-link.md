# Copy link in the native Explorer

## Problem
The web Explorer offers "Copy link" for a file (a shareable address on the files host, when this machine has one). The native Explorer left it on the dashboard.

## Goal
An opened file shows "Copy link" beside "Copy path" when the server has a link for it.

## Scope
- `GET /api/file-link?path=<absolute path>` (existing route) is asked once per opened file; `url: null`, a failure or an unreachable server means no button, as on the web.
- `ExplorerLogic.linkPath`, `ExplorerData.link`, button in `ExplorerFileView`.
- Not carried over: the Recent chip and the activity strip over a folder.

## Constraints
No new route, no new dependency. Unit-tested in `ExplorerLogicTest`.

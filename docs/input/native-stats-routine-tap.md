# A tap on a routine row in the native Stats opens its sessions

## Problem
`android/README.md` listed the tap on a routine row of Stats as not carried over. On the web, a row of "Spend per routine" jumps to Sessions narrowed to that routine; on the phone the row did nothing, so finding what a costly routine had run meant opening Sessions and picking it by hand.

## Goal
Tapping a routine's row in the native Stats opens the native Sessions screen showing only that routine's sessions.

## Scope
- `StatsParts.spend` makes each row tappable and hands the routine name to `StatsScreen`, which passes it to `NativeHomeActivity`.
- `SessionsScreen.showRoutine` calls `SessionsFilters.pickRoutine`: agent All, Open now off, Routines on, that routine picked, saved under the web's keys.

## Constraints
- No new endpoint or dependency. A routine with no session in the loaded list shows every routine's sessions, as the web does.
- The pane links under a project in Stats stay on the dashboard.

# Held-alert count on the native snooze moon

## Problem
`android/README.md` listed the web's missed-alert badge as not carried over. On the web the moon button counts the alerts a snooze held back since the Recent alerts list was last opened; the phone's moon showed nothing, so a snooze that swallowed a "needs you" alert left no sign.

## Goal
The top bar's moon carries the amber count (and a spoken description) of held alerts the person has not seen, and opening Recent alerts clears it.

## Scope
- `AlertsLogic.heldSince` counts held alerts newer than the last visit; `AlertsBadge` keeps the last read and the visit time.
- `PanesScreen` reads `/api/alerts` at most once a minute while it polls; `AlertsScreen` marks the visit on each successful read; `TopIconBar` shows the count.

## Constraints
- No new endpoint, no new dependency. Only alerts a snooze held count (a muted pane's alerts were never meant to be sent), as on the web.

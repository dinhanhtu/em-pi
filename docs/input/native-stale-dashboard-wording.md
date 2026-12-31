# Say what the native pane controls do, not "the dashboard"

## Problem
The attention popup's "Open" tool was described to TalkBack as "Open the pane in the dashboard", and the Android README said a card's head and the pane More tray's Next "open the dashboard". None of them does: the card head, "Open" and Next all go to the native pane page or the neighbouring pane. Two more clickable views had no name, so the usage log showed them as `LinearLayout` or `FrameLayout`: a notice card on the PC's notices list and the full-screen image viewer.

## Goal
A control's spoken label, the README and the usage log say what it does.

## Scope
`AttentionPopup` ("Open the pane page"), `OsNoticesView` ("Select a notice") and `PaneTxPicture` ("Close the image viewer by tapping it"), plus the two README sentences.

## Constraints
No behaviour changes. Names are fixed words, never a notice title or a path.

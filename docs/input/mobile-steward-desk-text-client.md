# Ask the steward about all panes in the text client

## Problem
The phone's desk above the pane list answers "which first?" across every agent pane (`POST /api/steward`). The text client's steward (`w` in a pane, row RV) only reads one pane, so a person at a terminal had to open each pane to learn which one needed them.

## Goal
On the Panes list, `t` opens the steward's report across all agent panes; `a` asks it a question, and the digits send or open what it proposes, as in the single-pane report.

## Scope
`mobile/tui/steward.ts` (a null pane id posts to `/api/steward`), the steward mode in `tui/app.ts` and `tui/render.ts` (id null means the desk, Esc returns to the list), the Panes hint, a test in `tests/tui-steward.test.ts`, a README paragraph. The phone's tell-by-name shortcut and the model/focus pickers stay out.

## Constraints
No new route; the pane report still posts to `/api/panes/<id>/steward` with the same body.

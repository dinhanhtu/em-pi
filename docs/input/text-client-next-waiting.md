# Text client: jump to the next pane that needs you

## Problem
The phone's Panes list sorts panes that need you to the top, but pinned panes come first and a project filter or a long list pushes the waiting ones out of reach. In the text client `j` and `k` on the Panes list were the most used keys of the week (about 1800 presses); the person walks the rows one by one to find the pane that waits. `S` already jumps to the next suggested message, nothing jumps to the next pane that needs an answer.

## Goal
`u` on the Panes list moves the cursor to the next agent pane that needs you, wrapping round, so Enter opens it.

## Scope
`mobile/tui/next-waiting.ts` (the search, same panes as the phone's `otherWaitingNotice`: agent panes with status `attention`), `u` in `tui/app.ts`, the hint in `tui/render.ts`, `tests/tui-next-waiting.test.ts`, the README.

## Constraints
- Moves the cursor only; opening the pane stays Enter. No request is sent.
- Respects the list as shown (search words, project chip, agents-only), like `S`.
- Shell panes (no agent) never count, as on the phone.
- With nothing waiting it says so; the hint offers `u` only while a pane waits.
- Not in scope: a count of waiting panes in the hint (the tab badge has it).

# Ask the steward a question in the text client

## Problem
The phone's steward band has a question box (`POST /api/panes/<id>/steward {ask}`, row MH). The text client's `w` only asked for the plain report, so a person at a terminal could not ask "where is it stuck?" and had to read the whole report.

## Goal
On the text client's steward screen, `a` opens a one-line question box; Enter sends it and the answer replaces the report under a "You asked:" line.

## Scope
`mobile/tui/steward.ts` (`ask` argument, `askBoxKey`, `asked` on the report), the steward screen in `tui/app.ts` and `tui/render.ts`, a test in `tests/tui-steward.test.ts`, a README paragraph. The desk steward across panes (`POST /api/steward`), attachments and the model/focus pickers stay out.

## Constraints
An empty box or Esc asks nothing; no new route; the plain report on `w` posts the same empty body as before.

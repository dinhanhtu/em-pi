# Text client: attach a recent picture again

## Problem
The phone's attach box lists the pictures any paired device attached lately (`GET /api/uploads`, newest first) and attaches one again without uploading it a second time. The route scan lists `/api/uploads` among the routes no `mobile/tui` file calls: a screenshot sent to one agent from the phone had to be found on disk and uploaded again to show it to another from the terminal.

## Goal
`Tab` in the text client's attach prompt (`a` in an open pane) reads the recent pictures and shows one at a time with its place in the list and how long ago it was attached; `↑↓` (or `←→`) choose, Enter adds `@<path on the server>` to the message box exactly as a typed path does, without any upload, Esc returns to the path prompt. An empty list says so and leaves the prompt as it was.

## Scope
`mobile/tui/attach.ts`, the hook in `tui/app.ts` (`attachBoxKey`) and `tui/render.ts` (prompt and hint), `tests/tui-attach.test.ts`.

## Constraints
- Same list as the phone (the server's own, newest 18); nothing is uploaded or written.
- Not in scope: showing the picture itself (the text client has `I` for images in replies).

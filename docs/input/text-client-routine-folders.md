# Text client: the folders routines are read from

## Problem
The phone's Inbox has a *Project folders* box (`/api/routines/projects`): a folder added there shows its `.em/routines` on the Inbox and is run by the timer, and the folders of open terminals are offered so none has to be typed. The text client's route scan lists that route among those no `mobile/tui` file calls, so a person at a terminal has to reach for the phone to make a project's routines appear.

## Goal
`F` on the Inbox opens the list: the folder `em` runs in (always read), the folders added, and the open terminals' folders. Enter adds an offered folder, `n` types a full path, `x` stops reading a listed one.

## Scope
`mobile/tui/project-folders.ts` (keys, the two calls, the lines), a `folders` mode in `tui/app.ts` and `tui/render.ts`, the Inbox hint, `tests/tui-project-folders.test.ts`.

## Constraints
- Same requests and same words as the phone: add and stop reading are one request each with no question, a refusal is shown as the server words it, and a path must start with `/` (checked before sending).
- A refused typed path stays in the box so it can be corrected.
- `n` on the Inbox is already a new routine; the typing is inside the screen, so no clash. `F` was free.
- Not in scope: the phone's recent-folders memory, completing a path with Tab.

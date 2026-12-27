# Text client: an open pane's last reply in Vietnamese

## Problem
The phone's VI button turns a pane card's last reply into Vietnamese (`POST /api/translate`). The text client's route scan lists `/api/translate` among the routes no `mobile/tui` file calls, so a person at a terminal reads every reply in English only.

## Goal
`d` (dịch) in an open agent pane translates the pane's last reply and shows it in a scrollable screen; `y` copies it, Esc returns to the pane.

## Scope
`mobile/tui/vi.ts` (reply text, the call, the lines), a `vi` mode in `tui/app.ts` and `tui/render.ts`, the pane hint, `tests/tui-vi.test.ts`.

## Constraints
- Same words as the phone card: `lastReplyMd`, else `lastReply`. Same project name as the card sends.
- A helper that is down is reported; the terminal does not show English as if it were translated. A pane with no reply is not sent.
- `U` is already relaunch-and-resume and `V` is visual copy, hence `d`.
- Not in scope: translating a transcript message (the phone's per-message VI), toggling back to English in place.

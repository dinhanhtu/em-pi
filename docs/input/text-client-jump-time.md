# Text client: open a transcript at a moment

## Problem
The phone's transcript search has *Jump to a time* (`web/src/ui/JumpTime.tsx`): a date and time, or Start / An hour ago / A day ago, opens the session at the first message at or after it (`GET /api/sessions/:id?time=`, `?span=1`). The text client's transcript opens at its end (or at a search hit) and `o` loads 40 older messages at a time, so reaching yesterday's work in a long session means paging back by hand.

## Goal
`t` in a transcript asks for a time and opens the transcript from the first message at or after it.

## Scope
`mobile/tui/jump-time.ts` (reading the typed time, the paths, the prompt), a `jump` field on the `read` mode in `tui/app.ts` and its rows in `tui/render.ts`, `tests/tui-jump-time.test.ts`.

## Constraints
- Same requests as the phone: `?span=1` when the prompt opens (its range is shown and relative times count back from the last message, as the phone's presets do), then `?time=`, then the page from that message as a search hit opens.
- Typed times are local: `start`, `end`, `90m`/`1h`/`2d`/`1w`, `09:30` (the last message's day), `12-25 14:00`, `2026-12-25`. Anything else is refused before sending.
- A session without timestamps shows the server's refusal and no prompt opens.
- `t` was free in the transcript (it is Tab inside an open pane's screen, not here).
- Not in scope: a date picker.

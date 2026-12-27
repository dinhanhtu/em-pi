# Text-client model change: stop the doomed POST, tame the view storm, handle the empty account

## Problem
The one rage cluster in the week's usage log that postdates the Enter fix (`2dfdb2f`, Dec 25 01:47) is the pane's model change. From `usage.jsonl` (Dec 25 11:12, ~lines 8250-8345): tap `pane: i`, then ONE render pass logs ~16 alternating `view` events `text client confirm` ↔ `text client pane` within 8 ms, then `POST /api/panes/:id/model` 400, then `pane: enter` rage ×4 and a 33-tap `k` burst. Related rows: `GET /api/panes/:id/account` 404 ×7 (Dec 20-22) — `openModel` asks a pane with no captured context for its model and only gets a 404. The server side is fine: `mobile/pane-model.ts` refuses a non-one-word name with a clear 400, pinned by `mobile/tests/pane-model.test.ts`.

## Goal
- The model box validates the typed name with `isModelName` (`mobile/launch.ts`) before posting, and says why locally instead of round-tripping a doomed request (the same pattern as line-box validation).
- `openModel` on a pane without account context says so and offers an empty box, instead of failing with the 404 that lands in the usage log.
- Explain (and log away) the confirm↔pane `view` storm: one key batch producing ~14 mode-transition view events makes `view` counts and rage context unusable around boxes.

## Scope
`mobile/tui/model.ts` (validation step or refusal text in `ModelStep`), its hook and the mode logging in `mobile/tui/app.ts`, tests in `mobile/tests/tui-model.test.ts`.

## Constraints
- All three touch `mobile/tui/app.ts`, which another agent is actively editing (answer-send feature) — implement only once it is clean.
- The phone's model box (`PaneAccount.tsx`, also dirty) posts the same route and should get the same pre-check as a follow-up slice.

## Status
- Text client: the model box validates with `isModelName` (built earlier).
- Phone (row RY): `PaneModel.tsx` and `BulkModel.tsx` check the name with the same rule before posting. The empty-account 404 and the confirm↔pane `view` storm are not part of that slice and stay open.

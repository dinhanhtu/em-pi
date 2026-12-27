# Text client: Tab finishes a model name from omp's list

## Problem
The phone's model boxes suggest the matches from omp's list (`GET /api/routines/models`, the `ModelField`). The route scan lists that route among those no `mobile/tui` file calls, so a person at a terminal types `alibaba-token-plan/qwen4-max` in full, with no way to see what names exist.

## Goal
In the text client's model prompts (`M` in an open pane, `M` on the Panes list), Tab finishes the typed name from the list: one match fills the box, several fill their shared start and are listed under the prompt.

## Scope
`mobile/tui/model-complete.ts` (the list, the match, the row), the `tab` key in `tui/model.ts`, the two boxes in `tui/app.ts`, the row and hints in `tui/render.ts`, `tests/tui-model-complete.test.ts`.

## Constraints
- Same matching as the phone (`modelMatches`: the typed text anywhere in the name). A name the list lacks still works: it is free text.
- The list is asked once per client; a failed or empty answer is asked again by the next box, and Tab says there is no list yet.
- Not in scope: agy's models (`/api/routines/agy-models`), the routine and open-agent model boxes.

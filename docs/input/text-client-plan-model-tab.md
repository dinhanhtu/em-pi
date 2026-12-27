# Text client: Tab finishes the model of the Monitor's plan

## Problem
The phone's Monitor settings box suggests the plan's model from omp's list and from agy's (`GET /api/routines/models`, `GET /api/routines/agy-models`). The route scan lists `agy-models` among the routes no `mobile/tui` file calls, and the plan's `m` prompt in the text client still takes the model typed in full.

## Goal
In the plan's model prompt (`P` on the Monitor tab, then `m`), Tab finishes the typed name from omp's models and agy's (`agy/<model>`): one match fills the box, several fill their shared start and are listed under the prompt.

## Scope
`mobile/tui/model-complete.ts` (`loadPlanModels`, `tabInto`, shared with `tui/model.ts`), `tui/monitor-plan.ts` (the prompt, its row and hint), the list asked in `tui/app.ts`, `tests/tui-monitor-plan.test.ts`.

## Constraints
- Same matching and rows as the model prompts of a pane. A name the lists lack is free text.
- agy's list is asked only by this box; a failed answer leaves omp's list whole.
- Not in scope: the routine's and the open agent's model boxes.

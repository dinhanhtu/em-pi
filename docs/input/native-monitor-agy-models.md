# agy's models in the native Monitor's plan model box

## Problem
`android/README.md` listed "agy's models in the plan model's suggestions" as not carried over from the Monitor. The web page offers them in the "Plan with" box (pick `agy/…` to ask agy instead of omp); the native box only listed omp's models, so an agy model had to be typed from memory.

## Goal
Focusing the "Plan with (optional)" box in the native Monitor's plan settings offers agy's models after omp's, named `agy/<model>`: they match what is typed, and `agy` gets its own provider chip.

## Scope
- `BulkModelField` takes a `withAgy` flag and asks `/api/routines/agy-models` once per app run, separately from omp's list, so the other boxes (bulk model, pane steward, open agent) never wait for it.
- `BulkModelLogic.withAgy` joins the two lists; tested in `BulkModelLogicTest`.
- Only `MonitorSettings` turns it on, as the web does.

## Constraints
- No new endpoint, no new dependency. An unreachable agy list costs only its suggestions; any name still works typed.

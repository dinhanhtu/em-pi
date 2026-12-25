# Bulk model change from the text client's Panes tab

## Problem
Moving every agent off an exhausted plan is a routine the phone has (`BulkModel.tsx` over `POST /api/panes/model`, backlog row JI) but the text client only changes one pane at a time with `M`. The QN/QO route scan (routes the phone calls that no `mobile/tui/` file does, needing no new screen) leaves `/api/panes/model` as the last pane-area route the text client does not reach — the rest are settings, voice or pairing.

## Goal
A key on the text client's Panes tab opens the existing model prompt; Enter posts the typed model for every listed omp or Claude Code pane that the current project filter shows. The server already tries each pane in turn, leaves a working one alone (409) and answers per pane, so the client just reports: `3 changed, 1 working skipped: name, 1 refused: name`.

## Scope
Reuse `modelAgent`/`modelKey`/`modelPrompt` from `mobile/tui/model.ts`, add a `bulkChange` call there, wire the key in `mobile/tui/app.ts` (Panes-tab keys + hint), tests in `mobile/tests/tui-model.test.ts`.

## Constraints
- Needs `mobile/tui/app.ts` free — another agent is editing it now.
- Same 100-pane cap and pane-id shape the phone sends; no new server route.

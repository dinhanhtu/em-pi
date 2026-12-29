# Activity strip under a task's send-to agent in the native Tasks screen

## Problem
`android/README.md` listed the sent-to agent's activity strip as left on the dashboard. On the phone, picking an agent to hand a task to gave no sign of whether it was free: what it did lately, or the tool it was in the middle of.

## Goal
Under the agent picker of an open task the native Tasks screen shows the picked agent's activity strip (web `TaskRow.tsx` / `ActivityStrip.tsx`), the one the Panes card draws (`PaneHeadActivity`). It follows the picker and the panes read the open task already makes.

## Scope
- `TaskPanel.sendRow` adds the strip below the picker row and updates it when another agent is picked.
- The screen's redraw key now includes each pane's activity, tool, jobs and subs, so a poll that only changes those redraws the strip.

## Constraints
- No new endpoint, no new dependency. Hidden when the agent has nothing to show.

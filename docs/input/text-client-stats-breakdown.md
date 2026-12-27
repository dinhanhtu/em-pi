# Text client: the models and projects behind a Stats agent

## Problem
The phone's Stats screen lists, for the agent picked and the range, the totals, the spend per day and the models and projects that took it (`GET /api/stats?range=&source=`). The route scan lists `/api/stats` among the routes no `mobile/tui` file calls: the text client's Stats tab stops at one row per agent, so *which model or project cost this week* could only be read on the phone.

## Goal
`b` on the Stats tab opens a screen for one agent: requests and errors, estimated cost (tokens for agy and the Alibaba plan, as on the phone), tokens, cache hit, the change against the stretch before, a bar per day with the peak, and the By model and By project rankings with each row's share and what the listed rows leave out. `←→` pick the agent, `[ ]` the range, `r` reads again, `q` goes back.

## Scope
`mobile/tui/breakdown.ts`, the hook in `tui/app.ts` and `tui/render.ts`, `tests/tui-breakdown.test.ts`. The foot lines per agent move from `Stats.tsx` to `statsCompare.ts` (`STATS_FOOT`) so both screens say the same.

## Constraints
- Same figures and words as the phone: shares, `restLabel`, `versusBefore`, `peakLabel`, `folderLabel` for omp and Alibaba folders.
- Read-only; opens on the agent with the most requests in the range.
- Not in scope: the phone's per-project pane strips and the routine spend (already in the Stats tab).

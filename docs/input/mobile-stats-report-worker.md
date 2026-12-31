# Move the /api/stats report off the event loop

## Problem
`GET /api/stats` answers with `buildReport` (`mobile/stats.ts:82`), which runs six full
scans of omp's stats database (`GROUP BY model`, `GROUP BY folder`, the overall totals,
speed, the time series, the previous window) synchronously on the request thread, once
per range every 30 s through `ompReport`'s TTL cache (`mobile/stats-summary.ts:16`).
Measured cold on an idle host (Dec 25): `7d` 172 ms, `all` 1114 ms — on the loaded host
the journal shows this class of scan stalling the loop for seconds (QP just fixed the
same shape for `/api/stats/routines`; the `all` series has no timestamp filter, so it is
the worst single query left on the loop).

## Goal
`GET /api/stats` never blocks the event loop: the report is computed in a worker thread
and served from the last finished pass, like `session-totals.ts` and, since QP,
`routine-spend.ts`.

## Scope
Split `buildReport` into a pure scan module + a worker + a served cache in
`stats-summary.ts` (`ompReport` today). `buildSummary`/`buildAlibaba` keep their shape;
`refreshStats` is already off-loop (spawn + await). Roughly the QP change.

## Constraints
- `buildReport` runs in both Bun (server) and the TUI's one-off scripts — keep the
  direct sync export callable, as `readTotals` and `routineSpend` are.
- A first request after boot serves an empty/partial report until the pass lands;
  the phone's Stats page already tolerates missing sources.
- Server change needs a service restart to take effect (restart is left to the user).

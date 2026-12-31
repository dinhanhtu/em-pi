# Contract: EPI-AGGR-CT-001 — `agy` Ghost & Recap API

## Endpoint

`GET /api/panes/:id/ghost` (existing route in `mobile/ghost-routes.ts`)

### Auth

Requires existing `isAuthed(req, token)` check. Unauthenticated requests return `401 { ok: false, error: "unauthorized" }`.

### Response (`200 OK`)

```json
{
  "ok": true,
  "ghost": "Run the focused unit tests and report results.",
  "recap": "Updated ghost-routes.ts to support agy transcript hints and added unit tests."
}
```

- For `omp` / `claude`: `ghost` behavior is unchanged; `recap` may be omitted or `null`.
- For `agy` when busy, disabled (`EM_PI_AGY_GHOST=0`), uncached while generating, no transcript, or LLM unavailable: `{ "ok": true, "ghost": null, "recap": null }`.
- Never blocks the HTTP response waiting for the local LLM.

## Snapshot Field (Existing)

`p.ghost: string | null` on pane objects returned by `buildSnapshot()` (`mobile/snapshot.ts`). Consumed unchanged by:
- Phone UI
- TUI (`mobile/tui/suggest.ts`)
- Autopilot (`mobile/autopilot-suggest.ts`)

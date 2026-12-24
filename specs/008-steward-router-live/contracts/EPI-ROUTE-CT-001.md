# Contract: EPI-ROUTE-CT-001 — `POST /api/router` + `GET /api/router/status`

Crosses: phone web client ⇄ dashboard server ⇄ llama-router.service (:11436).
Serves: EPI-ROUTE-FR-001, FR-002, FR-003, FR-004, FR-005, FR-009, FR-010; behaviors API-012…016, AUTH-007, BL-012…014.

## `POST /api/router`

Handled in `mobile/router-routes.ts`, mounted from `mobile/route-chain.ts`.

### Auth

- Requires write access (`requireWrite(req, token)`) like every model-call route: no/wrong token →
  `401 {ok:false,error}`; authed read-only device → `403 {ok:false,error}`.

### Request body (JSON)

```json
{ "text": "ask the em-pi pane to run the tests" }
```

- `text` trimmed, clamped to 600 chars (harness `MESSAGE_CHARS`); empty/whitespace/non-string or
  unparseable body → `400 {ok:false,error}`; records nothing.

### Response — always 200 on success paths, `state` discriminator

```json
{
  "ok": true,
  "state": "proposed",            // proposed | none | off
  "reason": null,                  // for off: "down" | "busy" | "timeout" | "reject" | "error"
  "tookMs": 312,
  "decision": { "do": "forward", "pane": "%11", "skill": null, "skip": 2 },
  "label": "Send to em-pi pane"   // words for the card; server-built from the snapshot
}
```

- `decision` is exactly `model/steward/decision.ts`'s `Decision` union (`forward | start | call |
  show | ask`), validated against **this request's** snapshot; `state:"none"` when the model answered
  `ask`; `proposed` only for the four actionable ones.
- Server NEVER executes; every id in the response exists in the snapshot at response time.
- Single-flight: while one model call runs, further POSTs → `200 {ok:true,state:"off",reason:"busy"}`.
- Method other than POST → `405`. Non-JSON → `400`.

## `POST /api/router/confirm`

Completes the pending collection row (CT-002) for a proposal: `{id, action}` — `action` is the
decision actually executed (equals the proposal, or the manual choice when `edited`). Requires write
access; unknown/expired id → `404 {ok:false,error:"No such proposal."}`. Answers `{ok:true}`; the
client then runs the existing action route. This endpoint executes nothing itself.

## `GET /api/router/status`

- Any authenticated caller (`isAuthed`); answers from the TTL-cached probe (one `/health` request per
  `HEALTH_TTL_MS` across all callers).

```json
{ "ok": true, "up": true, "lastError": null, "p50Ms": 290, "lastAt": 1798139000000, "rows": 1341 }
```

- `rows` is the collection row count only (never row contents); `up:false` carries the last probe error.

## Load & degradation

- ≤ 1 in-flight llama request per dashboard; over-budget calls are aborted and answered
  `off(timeout)`; late answers are discarded (BL-014).
- Server down/refusing → `off(down)`; no retry storm (the affordance itself hides on `up:false`).

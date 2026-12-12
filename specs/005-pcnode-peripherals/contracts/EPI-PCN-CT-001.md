# Contract: EPI-PCN-CT-001 — GET /api/state

**Contract ID**: `EPI-PCN-CT-001` · **Type**: REST · **Status**: Frozen
**Maps to**: FR `[EPI-PCN-FR-002, FR-005, FR-006, FR-007, FR-009]` · US `[US1, US2, US3]`

## Operation
- **Summary**: one snapshot of everything the panel renders.
- **Endpoint**: `GET /api/state` · **Auth**: bearer token or pcnode cookie

## Response
**Success — `200 OK`** (`application/json`):
```json
{
  "sink": { "volume": 0.45, "muted": false },
  "source": { "volume": 1.0, "muted": false },
  "brightness": { "value": 19393, "max": 19393, "pct": 100 },
  "monitors": [{ "name": "FALLBACK", "disabled": false }],
  "camera": true
}
```
Missing CLI tools zero their field; the call never fails as a whole.

**Errors**: 401 `{ "error": "unauthorized" }` without a valid token.

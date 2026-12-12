# Contract: EPI-PCN-CT-003 — PUT /api/brightness

**Contract ID**: `EPI-PCN-CT-003` · **Type**: REST · **Status**: Frozen
**Maps to**: FR `[EPI-PCN-FR-006]` · US `[US2]`

## Operation
- **Summary**: set main backlight brightness.
- **Endpoint**: `PUT /api/brightness` (also POST) · **Auth**: token

## Request
```json
{ "pct": 65 }
```
Clamped to 0–100.

## Response
**Success — `200 OK`**: `{ "ok": true, "pct": 65 }`
**Errors**: 401; 502 with the brightnessctl message when it fails.

# Contract: EPI-PCN-CT-002 — PUT /api/volume

**Contract ID**: `EPI-PCN-CT-002` · **Type**: REST · **Status**: Frozen
**Maps to**: FR `[EPI-PCN-FR-005, FR-011]` · US `[US2]`

## Operation
- **Summary**: set volume percent and/or mute on a wpctl device.
- **Endpoint**: `PUT /api/volume` (also accepts POST) · **Auth**: token

## Request
Body (`application/json`):
```json
{ "device": "@DEFAULT_AUDIO_SINK@", "pct": 40, "mute": false }
```
`device` required (numeric id or `@DEFAULT_*@` handle); `pct` 0–150 clamped;
`mute` bool. At least one of `pct`/`mute`.

## Response
**Success — `200 OK`**: `{ "ok": true }`
**Errors**: 400 `bad device` / `nothing to set`; 401 unauthorized;
502 `{ "error": "wpctl: ..." }` when the command fails.

# Contract: EPI-PCN-CT-005 — POST /api/mic

**Contract ID**: `EPI-PCN-CT-005` · **Type**: REST · **Status**: Frozen
**Maps to**: FR `[EPI-PCN-FR-008]` · US `[US3]`

## Operation
- **Summary**: record the default input on demand; nothing stored afterwards.
- **Endpoint**: `POST /api/mic` · **Auth**: token

## Request
```json
{ "seconds": 5 }
```
Optional; clamped to 1–10 (default 5).

## Response
**Success — `200 OK`**: `audio/wav` bytes (S16_LE, 48 kHz, mono).
**Errors**: 401; 502 with the arecord message when recording fails.

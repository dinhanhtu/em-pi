# Contract: EPI-PCN-CT-006 — POST /api/camera

**Contract ID**: `EPI-PCN-CT-006` · **Type**: REST · **Status**: Frozen
**Maps to**: FR `[EPI-PCN-FR-009]` · US `[US3]`

## Operation
- **Summary**: one frame from the first working /dev/video0|1.
- **Endpoint**: `POST /api/camera` · **Auth**: token · body: none

## Response
**Success — `200 OK`**: `image/jpeg` (≤1280×720, quality 3).
**Errors**: 401; 502 `{ "error": "no camera frame" | ffmpeg message }`.
The panel hides the button when `/api/state` reports `camera: false`.

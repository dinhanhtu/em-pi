# Contract: EPI-PCN-CT-004 — POST /api/display

**Contract ID**: `EPI-PCN-CT-004` · **Type**: REST · **Status**: Frozen
**Maps to**: FR `[EPI-PCN-FR-007, FR-011]` · US `[US2]`

## Operation
- **Summary**: DPMS off/on for one monitor or all.
- **Endpoint**: `POST /api/display` · **Auth**: token

## Request
```json
{ "action": "off", "name": "HDMI-A-1" }
```
`action` ∈ {`on`,`off`}; `name` optional (omit = all monitors), pattern
`^[A-Za-z0-9._-]{1,64}$`.

## Response
**Success — `200 OK`**: `{ "ok": true }`
**Errors**: 400 `action must be on or off` / `bad monitor name`; 401;
502 with the hyprctl message.
